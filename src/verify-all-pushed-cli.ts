#!/usr/bin/env node
import { checkFolders, defaultExcludes } from "./index";
import yargs = require("yargs");

export interface CliOptions {
    inPaths: string[];
    omit: string[];
    include: string[];
}

interface YargsOptions extends CliOptions {
    _: string[];
}

function gatherOptions(): CliOptions {
    const raw = yargs(process.argv.slice(2))
            .usage(`
usage: $0 <path> ...{path path path}
       with no supplied paths, will operate on current working directory`.trim())
            .option("omit", {
                description: "Omit paths by folder name, wherever they are found",
                type: "array",
                demandOption: false,
                default: ["node_modules"]
            }).option("include", {
                description: "Include paths which would normally be omitted",
                type: "array",
                demandOption: false,
                default: []
            })
            .argv as unknown as YargsOptions,
        inPaths = raw._;
    if (inPaths.length === 0) {
        inPaths.push(".");
    }
    return {
        ...raw,
        inPaths: raw._
    } as CliOptions;
}

function resolveOmit(
    omit: string[],
    include: string[]
) {
    const set = new Set(omit.concat(defaultExcludes));
    for (const item of include) {
        set.delete(item);
    }
    return Array.from(set);
}

(async function main() {
    const
        args = gatherOptions(),
        omit = resolveOmit(args.omit, args.include);
    for (const folder of args.inPaths) {
        await checkFolders({
            at: folder,
            quiet: false,
            omit
        });
    }
})();
