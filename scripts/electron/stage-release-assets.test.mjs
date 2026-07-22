import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import {
  buildMacReleasesManifest,
  stageElectronReleaseAssets,
} from "./stage-release-assets.mjs";

describe("stage-release-assets", () => {
  it("应为 macOS 合成 RELEASES.json 并指向 CDN zip", () => {
    const manifest = buildMacReleasesManifest({
      version: "1.0.0",
      zipBasename: "WeCollect-1.0.0-arm64-mac.zip",
      feed: "darwin-arm64",
      updatesBaseUrl: "https://updates.aiearn.me",
      productPrefix: "wecollect",
    });
    assert.equal(manifest.currentRelease, "1.0.0");
    assert.equal(
      manifest.releases[0].updateTo.url,
      "https://updates.aiearn.me/wecollect/stable/darwin-arm64/WeCollect-1.0.0-arm64-mac.zip",
    );
  });

  it("应从 electron-builder 产出暂存 mac 资产并生成 feed", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "wecollect-stage-release-"),
    );
    const distDir = path.join(root, "dist");
    const outDir = path.join(root, "release-assets", "aarch64-apple-darwin");
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(
      path.join(distDir, "WeCollect-1.0.0-arm64.dmg"),
      "dmg",
    );
    fs.writeFileSync(
      path.join(distDir, "WeCollect-1.0.0-arm64-mac.zip"),
      "zip",
    );

    const copied = stageElectronReleaseAssets({
      distDir,
      outDir,
      targetTriple: "aarch64-apple-darwin",
      version: "v1.0.0",
    });

    const names = copied.map((item) => path.basename(item.destination)).sort();
    assert.deepEqual(names, [
      "RELEASES.json",
      "WeCollect-1.0.0-arm64-mac.zip",
      "WeCollect-1.0.0-arm64.dmg",
    ]);

    const manifest = JSON.parse(
      fs.readFileSync(path.join(outDir, "RELEASES.json"), "utf8"),
    );
    assert.equal(manifest.currentRelease, "1.0.0");
    assert.match(
      manifest.releases[0].updateTo.url,
      /wecollect\/stable\/darwin-arm64\/WeCollect-1\.0\.0-arm64-mac\.zip$/,
    );
  });

  it("应拒绝 .sig 等禁止遗留产物", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "wecollect-stage-legacy-"),
    );
    const distDir = path.join(root, "dist");
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, "WeCollect-1.0.0-arm64.dmg"), "dmg");
    fs.writeFileSync(path.join(distDir, "WeCollect-1.0.0-arm64-mac.zip"), "zip");
    fs.writeFileSync(path.join(distDir, "WeCollect-1.0.0-arm64.sig"), "sig");

    assert.throws(
      () =>
        stageElectronReleaseAssets({
          distDir,
          outDir: path.join(root, "out"),
          targetTriple: "aarch64-apple-darwin",
          version: "1.0.0",
        }),
      /legacy updater assets/,
    );
  });

  it("应跳过 electron-builder 旁路 .blockmap 与 latest-mac.yml", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "wecollect-stage-blockmap-"),
    );
    const distDir = path.join(root, "dist");
    const outDir = path.join(root, "out");
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, "WeCollect-1.0.0-arm64.dmg"), "dmg");
    fs.writeFileSync(path.join(distDir, "WeCollect-1.0.0-arm64-mac.zip"), "zip");
    fs.writeFileSync(
      path.join(distDir, "WeCollect-1.0.0-arm64-mac.zip.blockmap"),
      "bm",
    );
    fs.writeFileSync(path.join(distDir, "latest-mac.yml"), "builder-side-effect");

    const copied = stageElectronReleaseAssets({
      distDir,
      outDir,
      targetTriple: "aarch64-apple-darwin",
      version: "1.0.0",
    });
    assert.equal(
      copied.some((item) => /\.blockmap$|latest-mac\.yml$/i.test(item.destination)),
      false,
    );
    assert.equal(fs.existsSync(path.join(outDir, "RELEASES.json")), true);
    assert.equal(fs.existsSync(path.join(outDir, "latest-mac.yml")), false);
  });
});
