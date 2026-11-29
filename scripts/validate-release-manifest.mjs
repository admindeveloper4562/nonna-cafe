import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [manifest, packageMetadata, appVersion] = await Promise.all([
  readFile(new URL("../release-manifest.json", import.meta.url), "utf8").then(JSON.parse),
  readFile(new URL("../package.json", import.meta.url), "utf8").then(JSON.parse),
  readFile(new URL("../VERSION", import.meta.url), "utf8").then((value) => value.trim()),
]);
const semver = /^\d+\.\d+\.\d+$/;

assert.match(manifest.manifestVersion, semver, "manifestVersion must use MAJOR.MINOR.PATCH");
assert.match(manifest.applicationVersion, semver, "applicationVersion must use MAJOR.MINOR.PATCH");
assert.equal(manifest.applicationVersion, packageMetadata.version, "release manifest and package versions must match");
assert.equal(manifest.applicationVersion, appVersion, "release manifest and VERSION must match");
assert.equal(manifest.status, "unreleased-candidate", "candidate must not claim a production release");
assert.match(manifest.targetMilestone, semver, "targetMilestone must use MAJOR.MINOR.PATCH");
assert.equal(manifest.specificationBaseline.version, "0.1.0");
assert.equal(manifest.specificationBaseline.commit, "a51150f149b158ae857364906bae95f30040082e");
assert.equal(manifest.specificationBaseline.path, "docs/baseline/0.1.0/");
assert.equal(manifest.specificationBaseline.immutable, true);
assert.match(manifest.source.checkpointCommit, /^[a-f0-9]{40}$/i);
assert.ok(Array.isArray(manifest.localMilestones) && manifest.localMilestones.length > 0);
assert.ok(manifest.localMilestones.every(({ version, status }) => semver.test(version) && status === "qualified-local"));

console.log(`Release manifest ${manifest.manifestVersion} valid; application ${manifest.applicationVersion} remains ${manifest.status}.`);
