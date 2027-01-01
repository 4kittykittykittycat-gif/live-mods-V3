#!/usr/bin/env python3
"""Rebuilds target_teavm_263/wasm-gc/minecraft-web-opus.js: libopus (WebAssembly) from the npm package opusscript.

    npm pack opusscript@0.1.1 && tar xzf opusscript-0.1.1.tgz && python scripts/build_opus_js.py package

Replaces the glue and the base64 module inside the existing file and keeps the code around them."""
import base64, pathlib, re, sys
OUT = pathlib.Path(__file__).resolve().parents[1] / "target_teavm_263/wasm-gc/minecraft-web-opus.js"
pkg = pathlib.Path(sys.argv[1]) / "build"
glue = (pkg / "opusscript_native_wasm.js").read_text("utf-8")
glue = glue[:glue.index("if (typeof exports === 'object' && typeof module")].replace("var Module = (() => {", "var createOpus = (() => {", 1).strip()
wasm = base64.b64encode((pkg / "opusscript_native_wasm.wasm").read_bytes()).decode()
src = OUT.read_text("utf-8")
a, b = src.index("var createOpus = "), src.index("var bin = atob(")
src = src[:a] + glue + "\n" + src[b:]
src = re.sub(r'atob\("[^"]*"\)', lambda m: 'atob("' + wasm + '")', src, count=1)
OUT.write_text(src, "utf-8", newline="\n")
print(OUT.name, len(src))
