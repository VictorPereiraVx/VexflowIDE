// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const esbuild=require('esbuild');const path=require('node:path');
esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/surface.js')],banner:{js:'/*! Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE */'},bundle:true,minify:true,format:'iife',target:'es2022',outfile:path.join(__dirname,'../extension/webview/city.js'),logLevel:'info'});
