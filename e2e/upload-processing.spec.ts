import { readFileSync } from "node:fs";
import ts from "typescript";
import { test, expect } from "./fixtures/test";

test("compresses a large image to bounded WebP and a 400px thumbnail in Chromium", async ({
  page,
}) => {
  // Execute the actual pure browser helper, with TypeScript syntax removed.
  const source = readFileSync(
    "apps/web/src/lib/upload/compressImage.ts",
    "utf8",
  ).replace(/^export /gm, "");
  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  }).outputText;
  const result = await page.evaluate<{
    originalSize: number;
    size: number;
    type: string;
    width: number;
    height: number;
    thumbWidth: number;
    thumbHeight: number;
  }>(`${javascript}\n(async()=>{
    const canvas=document.createElement('canvas');canvas.width=2400;canvas.height=1200;
    const ctx=canvas.getContext('2d');const data=ctx.createImageData(canvas.width,canvas.height);
    let seed=123;
    for(let i=0;i<data.data.length;i+=4){
      for(let channel=0;channel<3;channel++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data.data[i+channel]=seed>>>24;}
      data.data[i+3]=255;
    }
    ctx.putImageData(data,0,0);
    const original=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    const output=await compressImage(new File([original],'large.png',{type:'image/png'}));
    const thumb=await createImageBitmap(output.thumbnail);
    const result={originalSize:original.size,size:output.image.size,type:output.image.type,width:output.width,height:output.height,thumbWidth:thumb.width,thumbHeight:thumb.height};
    thumb.close();return result;
  })()`);
  expect(result.originalSize).toBeGreaterThan(6 * 1024 * 1024);
  expect(result.size).toBeLessThanOrEqual(2 * 1024 * 1024);
  expect(result.type).toBe("image/webp");
  expect([result.width, result.height]).toEqual([1600, 800]);
  expect([result.thumbWidth, result.thumbHeight]).toEqual([400, 200]);
});
