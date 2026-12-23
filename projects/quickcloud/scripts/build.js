
const fs = require("node:fs/promises");
const path = require("node:path");
const { createRequire } = require("node:module");

// Load dependencies from build/node_modules
const buildRequire = createRequire(
  path.join(__dirname, "../build/package.json")
);

const { minify: minifyHTML } = buildRequire("html-minifier-terser");
const CleanCSS = buildRequire("clean-css");
const { minify: minifyJS } = buildRequire("terser");

const ROOT = path.resolve(__dirname, "..");
const SITE_ROOT = path.join(ROOT, "site");
const OUTPUT_ROOT = path.join(ROOT, "out");
const OUT = path.join(OUTPUT_ROOT, "site");

const gitSha = process.env.GIT_SHA || "unknown";

async function getFiles(directory) {
  const entries = await fs.readdir(directory, {
    withFileTypes: true
  });

  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...await getFiles(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

async function writeFile(relativePath, content) {
  const destination = path.join(OUT, relativePath);

  await fs.mkdir(path.dirname(destination), {
    recursive: true
  });

  await fs.writeFile(destination, content);
}

async function buildHTML() {
  const entries = await fs.readdir(SITE_ROOT, {
    withFileTypes: true
  });

  const htmlFiles = entries.filter(
    entry => entry.isFile() && entry.name.endsWith(".html")
  );

  for (const file of htmlFiles) {
    const source = path.join(SITE_ROOT, file.name);
    const content = await fs.readFile(source, "utf8");

    const result = await minifyHTML(content, {
      collapseWhitespace: true,
      removeComments: true,
      removeRedundantAttributes: true,
      useShortDoctype: true,
      minifyCSS: true,
      minifyJS: true
    });

    await writeFile(file.name, result);

    console.log(`HTML: ${file.name}`);
  }
}

async function buildCSS() {
  const files = await getFiles(path.join(SITE_ROOT, "css"));

  const cleanCSS = new CleanCSS({
    level: 2
  });

  for (const file of files) {
    if (!file.endsWith(".css")) continue;

    const content = await fs.readFile(file, "utf8");
    // Pass the source path so CleanCSS resolves relative @imports from site/.
    const result = cleanCSS.minify({
      [file]: { styles: content }
    });

    if (result.errors.length > 0) {
      throw new Error(result.errors.join("\n"));
    }

    const relativePath = path.relative(SITE_ROOT, file);

    await writeFile(relativePath, result.styles);

    console.log(`CSS: ${relativePath}`);
  }

  // Root-level stylesheet
  const rootCSS = path.join(SITE_ROOT, "style.css");

  try {
    const content = await fs.readFile(rootCSS, "utf8");
    // A string input loses its filesystem context, so local imports such as
    // css/animate.css are incorrectly resolved from the process directory.
    const result = cleanCSS.minify({
      [rootCSS]: { styles: content }
    });

    if (result.errors.length > 0) {
      throw new Error(result.errors.join("\n"));
    }

    await writeFile("style.css", result.styles);

    console.log("CSS: style.css");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

async function buildJS() {
  const files = await getFiles(path.join(SITE_ROOT, "js"));

  for (const file of files) {
    if (!file.endsWith(".js")) continue;

    const content = await fs.readFile(file, "utf8");

    const result = await minifyJS(content);

    if (!result.code) {
      throw new Error(`JavaScript minification failed: ${file}`);
    }

    const relativePath = path.relative(SITE_ROOT, file);

    await writeFile(relativePath, result.code);

    console.log(`JS: ${relativePath}`);
  }
}

async function copyAssets() {
  for (const directory of ["images", "fonts"]) {
    const source = path.join(SITE_ROOT, directory);

    await fs.access(source);

    await fs.cp(
      source,
      path.join(OUT, directory),
      { recursive: true }
    );

    console.log(`ASSETS: ${directory}`);
  }
}

async function generateBuildInfo() {
  const buildInfo = {
    gitSha,
    buildTimestamp: new Date().toISOString()
  };

  await writeFile(
    "build-info.json",
    JSON.stringify(buildInfo, null, 2)
  );

  console.log("META: build-info.json");
}

async function main() {
  console.log("Starting QuickCloud build...");
  console.log(`Git SHA: ${gitSha}`);

  // Always start with a clean output directory.
  await fs.rm(OUTPUT_ROOT, {
    recursive: true,
    force: true
  });

  await fs.mkdir(OUT, {
    recursive: true
  });

  await fs.mkdir(
    path.join(OUTPUT_ROOT, "nginx"),
    { recursive: true }
  );

  await buildHTML();
  await buildCSS();
  await buildJS();
  await copyAssets();
  await generateBuildInfo();

  console.log("Build completed successfully!");
  console.log(`Output: ${OUT}`);
}

main().catch(error => {
  console.error("Build failed:", error);
  process.exitCode = 1;
});
