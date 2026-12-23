import ncnn,numpy as np,sys
from PIL import Image
m,src,out=sys.argv[1:4];n=ncnn.Net();n.opt.use_vulkan_compute=False;n.opt.num_threads=4;n.opt.use_fp16_packed=False;n.opt.use_fp16_storage=False;n.opt.use_fp16_arithmetic=False;n.opt.use_bf16_storage=False
n.load_param(m+'.param');n.load_model(m+'.bin')
a=np.asarray(Image.open(src).convert('RGB')).astype('f4')/255;a=np.pad(a,((12,12),(12,12),(0,0)),'reflect')
e=n.create_extractor();b=np.ascontiguousarray(a.transpose(2,0,1));mt=ncnn.Mat(b);e.input('data',mt);r,o=e.extract('output');o=np.array(o).transpose(1,2,0);s=o.shape[0]//a.shape[0];o=o[12*s:-12*s,12*s:-12*s]
Image.fromarray((o.clip(0,1)*255+.5).astype('uint8')).save(out);print(o.shape)
