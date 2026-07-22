import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import {
  DEFAULT_UPDATE_BASE_URL,
  buildElectronUpdateFeedUploadPlan,
  updateFeedUrlForPlatform,
} from "./update-feed-core.mjs";

describe("update-feed-core", () => {
  it("默认更新基址应为 updates.aiearn.me", () => {
    assert.equal(DEFAULT_UPDATE_BASE_URL, "https://updates.aiearn.me");
  });

  it("应按平台生成 wecollect feed URL", () => {
    assert.equal(
      updateFeedUrlForPlatform(undefined, "darwin", "arm64"),
      "https://updates.aiearn.me/wecollect/stable/darwin-arm64/RELEASES.json",
    );
    assert.equal(
      updateFeedUrlForPlatform(undefined, "win32", "x64"),
      "https://updates.aiearn.me/wecollect/stable/win32-x64",
    );
  });

  it("上传计划应包含 current 与版本化路径", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "wecollect-update-feed-core-"),
    );
    const assetsDir = path.join(root, "release-assets");
    const feedDir = path.join(assetsDir, "aarch64-apple-darwin");
    fs.mkdirSync(feedDir, { recursive: true });
    fs.writeFileSync(path.join(feedDir, "RELEASES.json"), "{}");

    const plan = buildElectronUpdateFeedUploadPlan({
      assetsDir,
      version: "1.0.0",
    });

    assert.equal(
      plan.some(
        (item) => item.key === "wecollect/stable/darwin-arm64/RELEASES.json",
      ),
      true,
    );
    assert.equal(
      plan.some(
        (item) =>
          item.key === "wecollect/stable/v1.0.0/darwin-arm64/RELEASES.json",
      ),
      true,
    );
  });
});
