import { folderExists } from "yafs";
import Git from "simple-git";
import { ctx } from "exec-step";
import * as path from "node:path";
import { ls } from "yafs";

export const defaultExcludes = [
    ".git",
    "node_modules"
];

export interface CheckFoldersOptions {
    at: string | string[];
    quiet?: boolean;
    omit?: string[];
}

export interface CheckFolderOptions {
    at: string;
    quiet: boolean;
    omit: string[];
}

export enum FolderStatus {
    notFound = "not found",
    isNotAGitRepo = "is not a git repo",
    isAFile = "is a file",
    upToDate = "up to date",
    isAheadOfOrigin = "is ahead of origin",
    isBehindOrigin = "is behind origin",
    hasUncommittedFiles = "has uncommitted files"
}

interface ResolvedOptions {
    at: string;
    quiet: boolean;
    omit: string[];
}

const defaultOptions: ResolvedOptions = {
    at: ".",
    quiet: false,
    omit: []
};

export interface CheckResult {
    path: string;
    status: FolderStatus;
}

async function resolveFoldersContainingDotGit(
    underFolders: string[],
    exclude: string[]
) {
    const result = new Set<string>();
    for (const folder of underFolders) {
        const gitFolders = await ls(
            folder, {
                match: /\.git/,
                exclude: exclude.map(s => new RegExp(s)),
                recurse: true,
                fullPaths: true
            }
        );
        for (const f of gitFolders) {
            result.add(f);
        }
    }
    return Array.from(result);
}

export async function checkFolders(options: CheckFoldersOptions): Promise<CheckResult[]> {
    const result = [];
    if (!Array.isArray(options.at)) {
        options.at = [ options.at ];
    }
    const toCheck = await resolveFoldersContainingDotGit(
        options.at,
        options.omit || []
    );
    // TODO: find sub-folders containing .git folders
    // -> these are the actual roots we're going to examine
    for (const p of toCheck) {
        const opts = {
            ...defaultOptions,
            ...options,
            at: p
        };
        result.push(await checkOneFolder(opts));
    }
    return result;
}

export async function checkOneFolder(options: CheckFolderOptions): Promise<CheckResult> {
    const
        opts = {
            ...defaultOptions,
            ...options
        } as ResolvedOptions;

    if (opts.quiet) {
        ctx.mute();
    } else {
        ctx.unmute();
    }

    if (!await folderExists(opts.at)) {
        return {
            path: opts.at,
            status: FolderStatus.notFound
        };
    }

    if (!await folderExists(path.join(opts.at, ".git"))) {
        return {
            path: opts.at,
            status: FolderStatus.isNotAGitRepo
        };
    }

    const git = Git(opts.at);
    await ctx.exec(
        `${opts.at}: fetching latest from remote`,
        async () => git.fetch()
    );
    let status = FolderStatus.upToDate;
    await ctx.exec(
        `${opts.at}: examining repo`,
        async () => {
            const gitStatus = await git.status();
            if (gitStatus.files.length) {
                status = FolderStatus.hasUncommittedFiles;
            } else if (gitStatus.ahead) {
                status = FolderStatus.isAheadOfOrigin;
            } else if (gitStatus.behind) {
                status = FolderStatus.isBehindOrigin;
            }
        });

    return {
        path: opts.at,
        status
    };
}
