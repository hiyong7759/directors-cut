import re,sys
L=eval(sys.argv[1]);s=open('one.sh').read();s=re.sub(r",lids:\[(\[[^\]]*\],?)*\]","",s).replace(",lashOn",",lids:[%s],lashOn"%','.join('[%s]'%','.join(map(str,p)) for p in L),1);open('one.sh','w').write(s)
