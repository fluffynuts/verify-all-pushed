import "expect-even-more-jest";
import { faker } from "@faker-js/faker";
import { Sandbox } from "filesystem-sandbox";
import { Repository } from "./repository";
import { checkFolders, FolderStatus } from "../src/verify-all-pushed";
import { ctx } from "exec-step";

describe(`check-for-unpushed-code`, () => {
    const { spyOn } = jest;
    describe(`when invoked on folder containing .git`, () => {
        describe(`when no changes`, () => {
            it(`should return a single result: up-to-date`, async () => {
                // Arrange
                const
                    origin = await Sandbox.create(),
                    originRepo = new Repository(origin.path);
                await originRepo.init();
                await origin.writeFile("README.md", faker.word.words({ count: { min: 5, max: 10 } }));
                await originRepo.commitAll(":tada: initial commit");

                const
                    clone = await Sandbox.create();
                await Repository.clone(origin.path, clone.path);
                // Act
                const result = await checkFolders({
                    at: clone.path,
                    quiet: true
                });
                // Assert
                expect(result.length)
                    .toEqual(1);
                const first = result[0];
                expect(first?.status)
                    .toEqual(FolderStatus.upToDate);
                expect(ctx.mute)
                    .toHaveBeenCalled();
                expect(ctx.unmute)
                    .not.toHaveBeenCalled();
            });
        });

        describe(`when remote has newer commits`, () => {
            it(`should return a single result: behind`, async () => {
                // Arrange
                const
                    origin = await Sandbox.create(),
                    originRepo = new Repository(origin.path);
                await originRepo.init();
                await origin.writeFile("README.md", faker.word.words({ count: { min: 5, max: 10 } }));
                await originRepo.commitAll(":tada: initial commit");

                const
                    clone = await Sandbox.create();
                await Repository.clone(origin.path, clone.path);
                await origin.appendFile("README.md", "\n\nNew content!");
                await originRepo.commitAll(":memo: forgot to add the new content");
                // Act
                const result = await checkFolders({
                    at: clone.path
                });
                // Assert
                expect(result[0])
                    .toEqual({
                        path: clone.path,
                        status: FolderStatus.isBehindOrigin
                    });
                expect(ctx.mute)
                    .not.toHaveBeenCalled();
                expect(ctx.unmute)
                    .toHaveBeenCalledOnce();
                expect(ctx.exec)
                    .toHaveBeenCalled();
            });
        });

        describe(`when local has unpushed commits`, () => {
            it(`should return a single result: ahead`, async () => {
                // Arrange
                const
                    origin = await Sandbox.create(),
                    originRepo = new Repository(origin.path);
                await originRepo.init();
                await origin.writeFile("README.md", faker.word.words({ count: { min: 5, max: 10 } }));
                await originRepo.commitAll(":tada: initial commit");

                const
                    clone = await Sandbox.create(),
                    cloneRepo = new Repository(clone.path);
                await Repository.clone(origin.path, clone.path);
                await clone.appendFile("README.md", "\n\nNew content!");
                await cloneRepo.commitAll(":memo: forgot to add the new content");
                // Act
                const result = await checkFolders({
                    at: clone.path
                });
                // Assert
                expect(result.length)
                    .toEqual(1);
                expect(result[0])
                    .toEqual({
                        path: clone.path,
                        status: FolderStatus.isAheadOfOrigin
                    });
            });
        });

        describe(`when local has uncommitted files`, () => {
            describe(`new file`, () => {
                it(`should return a single result: has uncommitted files`, async () => {
                    // Arrange
                    const
                        origin = await Sandbox.create(),
                        originRepo = new Repository(origin.path);
                    await originRepo.init();
                    await origin.writeFile("README.md", faker.word.words({ count: { min: 5, max: 10 } }));
                    await originRepo.commitAll(":tada: initial commit");

                    const
                        clone = await Sandbox.create();
                    await Repository.clone(origin.path, clone.path);
                    await clone.touch("moo.md");
                    // Act
                    const result = await checkFolders({
                        at: clone.path
                    });
                    // Assert
                    expect(result.length)
                        .toEqual(1);
                    expect(result[0])
                        .toEqual({
                            path: clone.path,
                            status: FolderStatus.hasUncommittedFiles
                        });
                });
            });
            describe(`modified file`, () => {
                it(`should return a single result: has uncommitted files`, async () => {
                    // Arrange
                    const
                        origin = await Sandbox.create(),
                        originRepo = new Repository(origin.path);
                    await originRepo.init();
                    await origin.writeFile("README.md", faker.word.words({ count: { min: 5, max: 10 } }));
                    await originRepo.commitAll(":tada: initial commit");

                    const
                        clone = await Sandbox.create();
                    await Repository.clone(origin.path, clone.path);
                    await clone.appendFile("README.md", "some new stuff");
                    // Act
                    const result = await checkFolders({
                        at: clone.path
                    });
                    // Assert
                    expect(result.length)
                        .toEqual(1);
                    expect(result[0])
                        .toEqual({
                            path: clone.path,
                            status: FolderStatus.hasUncommittedFiles
                        });
                });
            });
            describe(`staged file`, () => {
                it(`should return a single result: has uncommitted files`, async () => {
                    // Arrange
                    const
                        origin = await Sandbox.create(),
                        originRepo = new Repository(origin.path);
                    await originRepo.init();
                    await origin.writeFile("README.md", faker.word.words({ count: { min: 5, max: 10 } }));
                    await originRepo.commitAll(":tada: initial commit");

                    const
                        clone = await Sandbox.create(),
                        cloneRepo = await Repository.clone(origin.path, clone.path);
                    await clone.appendFile("README.md", "some new stuff");
                    await cloneRepo.addAll();
                    // Act
                    const result = await checkFolders({
                        at: clone.path
                    });
                    // Assert
                    expect(result.length)
                        .toEqual(1);
                    expect(result[0])
                        .toEqual({
                            path: clone.path,
                            status: FolderStatus.hasUncommittedFiles
                        });
                });
            });
        });
    });

    describe(`working recursively`, () => {
        it(`should report all folder states`, async () => {
            // Arrange
            const
                baseFolder = await Sandbox.create(),
                origin = await Sandbox.create(),
                originRepo = new Repository(origin.path);
            await origin.writeFile("README.md", "first commit");
            await originRepo.commitAll(":tada: first commit");

            const
                upToDate = await Repository.clone(
                    origin.path,
                    baseFolder.fullPathFor("up-to-date")
                ),
                ahead = await Repository.clone(
                    origin.path,
                    baseFolder.fullPathFor("ahead")
                ),
                behind = await Repository.clone(
                    origin.path,
                    baseFolder.fullPathFor("behind")
                ),
                uncommitted = await Repository.clone(
                    origin.path,
                    baseFolder.fullPathFor("uncommitted")
                );
            await originRepo.writeFile("README.md", "new readme contents");
            await originRepo.commitAll(":memo: new readme");

            await upToDate.pull();
            await ahead.pull();
            await uncommitted.pull();

            await ahead.writeFile("moo.md", "");
            await ahead.commitAll(":cow:");

            await uncommitted.writeFile("cow.md", "");
            // Act
            const result = await checkFolders({
                at: baseFolder.path,
                quiet: true
            });
            // Assert
            console.log(result);
            expect(result.length)
                .toEqual(4);

        });
    });

    beforeEach(() => {
        spyOn(ctx, "mute");
        spyOn(ctx, "unmute");
        spyOn(ctx, "exec")
            .mockImplementation(async (label, fn) => {
                return await fn();
            });
    });

    afterAll(async () => {
        await Sandbox.destroyAll();
    });
});
