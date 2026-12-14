const esbuild=require('esbuild');const path=require('node:path');
esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/surface.js')],bundle:true,minify:true,format:'iife',target:'es2022',outfile:path.join(__dirname,'../extension/webview/city.js'),logLevel:'info'});
