import { readBarcodes, prepareZXingModule } from "zxing-wasm/reader";
import fs from "fs";
import QRCode from "qrcode";
import { createCanvas, loadImage } from "canvas";
const wasmBinary = fs.readFileSync("../vendor/zxing_reader.wasm");
await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
const W=2000,H=1400,c=createCanvas(W,H),g=c.getContext("2d");
g.fillStyle="#ddd";g.fillRect(0,0,W,H);
const truth={};let n=0;
for(let r=0;r<5;r++)for(let k=0;k<5;k++){
  n++; const ans=(n*7+r)%4; truth[n]=ans;
  const png=await QRCode.toBuffer("QRQC:"+n,{margin:2,scale:6});
  const im=await loadImage(png);
  const jitter=(Math.random()-.5)*16*Math.PI/180;
  g.save();g.translate(200+k*400,140+r*280);g.rotate(ans*Math.PI/2+jitter);g.drawImage(im,-im.width/2,-im.height/2);g.restore();
}
const res=await readBarcodes(g.getImageData(0,0,W,H),{formats:["QRCode"],tryHarder:true,tryRotate:true,maxNumberOfSymbols:40});
let ok=0;
for(const x of res){const id=+x.text.split(":")[1];let o=((Math.round(x.orientation/90)%4)+4)%4;if(o===truth[id])ok++;}
console.log("detected",res.length,"/25 ; correct orientation",ok);
