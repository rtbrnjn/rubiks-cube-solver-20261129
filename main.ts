// NusaCube v2
import*as fs from'node:fs';
let F='URFDLB',Z=n=>new Uint8Array(n),I=n=>new Int32Array(n),U=n=>new Uint16Array(n),
C=[8,9,20,6,18,38,0,36,47,2,45,11,29,26,15,27,44,24,33,53,42,35,17,51],
E=[5,10,7,19,3,37,1,46,32,16,28,25,30,43,34,52,23,12,21,41,50,39,48,14],
CC='URF UFL ULB UBR DFR DLF DBL DRB',EC='UR UF UL UB DR DF DL DB FR FL BL BR',V=[0,1,2,4,7,9,10,11,13,16],
mk=_=>[8,8,12,12].map(Z),
inv=c=>{let r=mk(),i=0;for(;i<8;i++)r[0][c[0][i]]=i,r[1][c[0][i]]=(3-c[1][i])%3;for(i=0;i<12;i++)r[2][c[2][i]]=i,r[3][c[2][i]]=c[3][i];return r},
ok=c=>c[0].every((v,i)=>v==i&&!c[1][i])&&c[2].every((v,i)=>v==i&&!c[3][i]),
fF=s=>{let c=mk(),i=0,o,b,j,a,d;for(;i<8;i++){for(o=0,b=i*3;o<3&&(a=s[C[b+o]])!='U'&&a!='D';)o++;c[0][i]=CC.indexOf(a+s[C[b+(o+1)%3]]+s[C[b+(o+2)%3]])/4;c[1][i]=o}for(i=0;i<12;i++)a=s[E[i*2]],d=s[E[i*2+1]],j=EC.indexOf(a+d),c[2][i]=(j<0?EC.indexOf(d+a):j)/3,c[3][i]=+(j<0);return c},
sp=ms=>{let o=[],p;for(let m of ms)o.length&&(o[o.length-1]/3|0)==(m/3|0)?(p=(o.pop()%3+m%3+2)&3)&&o.push((m/3|0)*3+p-1):o.push(m);return o},
D=[],T=Z(324),AC=[],AE=[],K=I(78),
p4=a=>{let r=0,i=0,j,c;for(;i<3;i++){for(c=0,j=i+1;j<4;j++)a[j]<a[i]&&c++;r=r*(4-i)+c}return r},
q4=(x,o,b)=>{let v=[0,1,2,3],i=0,f=6;for(;i<4;i++)o[i]=b+v.splice(x/f|0,1)[0],x%=f,f/=3-i||1},
g4=(e,st,f)=>{let u=[],a=0,x=0,k=0,p;for(;k<12;k++)(p=e[f?11-k:k])>=st&&p<=st+3&&(a+=K[k*6+x+1],u[f?3-x++:x++]=p-st);return a*24+p4(u)},
p8=a=>{let u=[],d=[],c=0,x=0,y=0,j=0,v;for(;j<8;j++)(v=a[j])<4?(c+=K[j*6+x+1],u[x++]=v):d[y++]=v-4;return(c*24+p4(u))*24+p4(d)},
mem=new WebAssembly.Memory({initial:1024,maximum:1024}),B=new Uint8Array(mem.buffer),H=new Uint16Array(mem.buffer),G=new Int32Array(mem.buffer),
mp=0,nf=0,R,W,O={},A=(k,n)=>(mp=(mp+7)&~7,O[k]=mp,mp+=n,O[k]);
for(let n=0,k;n<=12;n++)for(K[n*6]=1,k=1;k<=5&&k<=n;k++)K[n*6+k]=K[(n-1)*6+k-1]+K[(n-1)*6+k];

{
let gO=(a,n,b)=>{let v=0,i=0;for(;i<n;i++)v=v*b+a[i];return v},sO=(a,v,n,b)=>{let p=0,i=n;for(;i--;)p+=a[i]=v%b,v=v/b|0;a[n]=(b-p%b)%b},
s4=(e,ix,st,f)=>{let u=[],a=ix/24|0,x=3,k=12,j=0,v=0,c;q4(ix%24,u,st);for(;k--;)e[f?11-k:k]=x>=0&&a>=(c=K[k*6+x+1])?(a-=c,u[f?3-x--:x--]):255;for(;j<12;j++)if(e[j]==255){while(v>=st&&v<=st+3)v++;e[j]=v++}},
q8=(a,ix)=>{let u=[],d=[],j=8,x=3,y=3,c=ix/576|0,v;q4((ix/24|0)%24,u,0);q4(ix%24,d,4);for(;j--;)a[j]=x>=0&&c>=(v=K[j*6+x+1])?(c-=v,u[x--]):d[y--]},
X=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],P=[],N=[],M={},S=[],SI=Z(18),i,j,k,m,s,u,v,w,a,b,c,d,p,q,r,x,
FD=[0,1,0,1,0,0,1,0,0,0,0,-1,0,0,1,1,0,0,0,-1,0,1,0,0,-1,0,0,0,0,1,0,0,-1,-1,0,0],
cp=(x,y)=>y.map(t=>x[t]),id=Z(54).map((_,i)=>i),
rot=(v,n)=>{let t=v[0]*n[0]+v[1]*n[1]+v[2]*n[2];return X(v,n).map((q,i)=>q+t*n[i])},mps=[];
for(i=0;i<6;i++){a=FD.slice(i*6,i*6+3);b=FD.slice(i*6+3,i*6+6);c=X(b,a);for(j=0;j<3;j++)for(k=0;k<3;k++)m=i*9+j*3+k,p=[0,1,2].map(t=>a[t]+(k-1)*b[t]+(j-1)*c[t]),P[m]=p,N[m]=a,M[''+p+a]=m}
for(i=0;i<6;i++){a=N[i*9];b=Z(54);for(j=0;j<54;j++)p=P[j],b[p[0]*a[0]+p[1]*a[1]+p[2]*a[2]==1?M[''+rot(p,a)+rot(N[j],a)]:j]=j;for(k=0,c=id;k<3;k++)c=cp(c,b),mps.push(c),D.push(fF([...c].map(t=>F[t/9|0]).join('')))}
let[S3,SF,SU,SL]=[([x,y,z])=>[y,z,x],([x,y,z])=>[-x,-y,z],([x,y,z])=>[-z,y,x],([x,y,z])=>[-x,y,z]].map(f=>{let r=Z(54);for(j=0;j<54;j++)r[M[''+f(P[j])+f(N[j])]]=j;return r});
for(i=0,a=id;i<2;i++,a=cp(a,SF))for(j=0,b=a;j<4;j++,b=cp(b,SU))for(k=0,c=b;k<2;k++,c=cp(c,SL))S[8*i+2*j+k]=c;
S[16]=S3;S[17]=cp(S3,S3);SI[16]=17;SI[17]=16;A('s',256);
for(i=0;i<16;i++)for(j=0;j<16;j++)k=S.findIndex(t=>t.every((v,x)=>v==S[i][S[j][x]])),B[O.s+i*16+j]=k,k||(SI[i]=j);
for(m=0;m<18;m++)for(s=0;s<18;s++)T[m*18+s]=mps.findIndex(t=>t.every((v,x)=>v==S[SI[s]][mps[m][S[s][x]]]));
let fc=Z(54),fe=Z(54),cP=[],eP=[],mF=Z(16);
for(i=0;i<24;i++)fc[C[i]]=i,fe[E[i]]=i;
for(s=0;s<16;s++)a=S[s],cP[s]=Z(8).map((_,i)=>fc[a[C[i*3]]]/3|0),eP[s]=Z(12).map((_,i)=>fe[a[E[i*2]]]>>1),mF[s]=fe[a[E[16]]]&1;
for(j=0;j<2;j++)AC[j]=Z(8).map((_,i)=>fc[S[16+j][C[i*3]]]),AE[j]=Z(12).map((_,i)=>fe[S[16+j][E[i*2]]]);

let Q=I(5e5),bfs=(n,t,o,sh)=>{B.fill(255,o,o+n);let h=0,l=1;B[o]=Q[0]=0;while(h<l){let x=Q[h++],nd=B[o+x]+1;for(m=0;m<18;m++)B[o+(v=t[x*18+m]>>>sh)]==255&&(B[o+v]=nd,Q[l++]=v)}},
fm=(n,g)=>{for(u=m=0;m<n;m++)j=g(m)/3|0,(i==6||j!=i&&j!=i-3)&&(u|=1<<m);return u};
for(k of'jkli')A(k,288);
for(s=0;s<16;s++)for(m=0;m<18;m++)k=s*18+m,B[O.j+k]=T[m*18+s],B[O.i+k]=T[m*18+SI[s]],B[O.k+k]=T[T[m*18+16]*18+s],B[O.l+k]=T[T[m*18+17]*18+s];
for(k of'n28 o448 h48 R28 S10 E240 B4374 q48 r48 V64 W64 X64 Y64 a520 b520 m12288'.split(' '))A(k[0],+k.slice(1));
for(i=0;i<7;i++){G[(O.n>>2)+i]=u=fm(18,t=>t);for(s=0;s<16;s++){for(v=m=0;m<18;m++)u&1<<m&&(v|=1<<B[O.j+s*18+m]);G[(O.o>>2)+s*7+i]=v}G[(O.R>>2)+i]=fm(10,t=>V[t])}
for(i=0;i<=10;i++)j=i%3,B[O.h+i*4+j]=i,B[O.h+i*4+(j+1)%3]=i+1,B[O.h+i*4+(j+2)%3]=i-1;B.set(V,O.S);

let tm=A('t',78732)>>1,tc=A('v',69984)>>1,co=Z(8),c2=Z(8),eo=Z(12),e2=Z(12),flM=U(36864),
b4=(k,st,f)=>{let t=A(k,427680)>>1;for(i=0;i<11880;i++){s4(eo,i,st,f);for(m=0;m<18;m++){for(b=D[m][2],j=0;j<12;j++)e2[j]=eo[b[j]];H[t+i*18+m]=g4(e2,st,f)}}};
for(i=0;i<2187;i++){sO(co,i,7,3);for(m=0;m<18;m++){for(b=D[m],k=0;k<8;k++)c2[k]=(co[b[0][k]]+b[1][k])%3;H[tm+i*18+m]=gO(c2,7,3)}for(s=0;s<16;s++){for(p=cP[s],k=0;k<8;k++)c2[k]=s&1?(3-co[p[k]])%3:co[p[k]];H[tc+i*16+s]=gO(c2,7,3)}}
bfs(2187,H.subarray(tm),A('w',2187),0);A('x',8748);
for(w=0;w<2187;w++){for(u=m=0;m<18;m++)!B[O.w+H[tm+w*18+m]]&&!(77463>>m&1)&&(u|=1<<m);G[(O.x>>2)+w]=u}
for(i=0;i<2048;i++){sO(eo,i,11,2);for(m=0;m<18;m++){for(b=D[m],k=0;k<12;k++)e2[k]=eo[b[2][k]]^b[3][k];flM[i*18+m]=gO(e2,11,2)}}
b4('D',8,1);b4('u',0,0);b4('d',4,0);

let slC=U(7920),slX=U(7920),flC=U(32768),fsR=I(65e3),stU=A('A',13e4)>>1;
for(i=0;i<495;i++)for(s4(eo,i*24,8,1),s=0;s<16;s++){for(p=eP[s],q=eP[SI[s]],u=v=x=k=0;k<12;k++)d=eo[p[k]],e2[k]=q[d],k<11&&mF[s]&&((d>=8)^(k>=8))&&(u|=1<<10-k);for(j=12;j--;)e2[j]>=8&&(v+=K[(11-j)*6+ ++x]);slC[i*16+s]=v;slX[i*16+s]=u}
for(i=0;i<2048;i++)for(sO(eo,i,11,2),s=0;s<16;s++){for(k=0;k<12;k++)e2[k]=eo[eP[s][k]];flC[i*16+s]=gO(e2,11,2)}
R=I(1013760).fill(-1);
for(i=0;i<495;i++)for(j=0;j<2048;j++)if(R[r=i<<11|j]==-1){fsR[c=nf++]=r;for(u=s=0;s<16;s++)v=slC[i*16+s]<<11|(flC[j*16+s]^slX[i*16+s]),v==r&&(u|=1<<s),R[v]==-1&&(R[v]=c<<4|SI[s]);H[stU+c]=u}
let fcm=A('f',nf*72)>>2,dU=O.D>>1,c1=A('C',1451520)>>1,ep2=A('e',806400)>>1,
bP2=(u,st,k)=>{let o=A(k,967680),h=0,l=1;B.fill(255,o,o+967680);B[o]=Q[0]=0;while(h<l){let x=Q[h++],nd=B[o+x]+1,p=x/24|0,mp=x-p*24;for(m=0;m<10;m++)B[o+(v=H[u+p*st+(st==18?V[m]:m)]*24+B[O.E+mp*10+m])]==255&&(B[o+v]=nd,Q[l++]=v)}};
for(c=0;c<nf;c++)for(r=fsR[c],u=(r>>>11)*432,v=(r&2047)*18,m=0;m<18;m++)G[fcm+c*18+m]=R[(H[dU+u+m]/24|0)<<11|flM[v+m]];
bfs(nf,G.subarray(fcm),A('g',nf),4);B.fill(255,A('p',nf*548),O.p+nf*548);B[O.p]=252;
for(i=0;i<40320;i++){q8(co,i);for(m=0;m<18;m++){for(b=D[m][0],k=0;k<8;k++)c2[k]=co[b[k]];H[c1+i*18+m]=p8(c2)}for(m=0;m<10;m++){for(b=D[V[m]][2],k=0;k<8;k++)c2[k]=co[b[k]];H[ep2+i*10+m]=p8(c2)}}
for(i=0;i<24;i++)for(m=0;m<10;m++)B[O.E+i*10+m]=H[dU+i*18+V[m]];
bP2(c1,18,'P');bP2(ep2,10,'Q');

let le=(v,s)=>{let o=[],b;for(v>>>=0;;){b=v&127;v>>>=7;if(!v&&(!s||!(b&64)))return[...o,b];o.push(b|128)}},
sc=(i,b)=>[i,...le(b.length),...b],tI=n=>[n,...Array(n).fill(127)],
OP={B:[2,64],L:[3,64],I:[4,64],'?':[4,127]},MM={r1:[45,0],r2:[47,1],r4:[40,2],w1:[58,0],w2:[59,1],w4:[54,2]},QM={q:[45,0],h:[65,1,116,47,1],d:[65,2,116,40,2]},PP={g:32,s:33,t:34,G:35,S:36,b:12,j:13,c:16};
[...'E)R~=!<>}{Z+-*/%&|^[]'].forEach((c,i)=>OP[c]=[5,11,15,69,70,71,72,74,78,76,104,106,107,108,110,112,113,114,115,116,118][i]);
let as=(n,s)=>{let o=n?[1,n,127]:[0];for(let k of s.match(/[rw]\d(?::(?:\d+|.))?|[qhd@].|[gstGSbjc]\d+|\d+|\S/g)){let[p,f]=k.split(':'),v=OP[k],q=QM[k[0]];o.push(...v!=null?v.map?v:[v]:MM[p]?[...MM[p],...le(f?O[f]??+f:0)]:q&&k[1]?[...q,...le(O[k[1]])]:PP[k[0]]?[PP[k[0]],+k.slice(1)]:[65,...le(k[0]=='@'?O[k[1]]:+k,1)])}return o.push(11),o},
lp=(v,l,b)=>` 0s${v}BLg${v} ${l}}j1${b}g${v} 1+s${v}b0))`,bm=(m,v,b)=>`BLg${m}~j1g${m}Zs${v}g${m}g${m} 1-&s${m}${b}b0))`,
p2=(f,t)=>`${f} 548*${t} 2]+qp${t} 3&1[]3&`,sP=w=>`g11${w} 2]+t17r1t7${w} 3&1[t18]3&3=Ig17g7 3g18[0 1-^&g2g18[|w1`,
uL=(g,x,m,l)=>`G${g}s2g2h${x}s${l}BLg2g0}j1g${l} 18*g2qq+h${m}s${l}g2 1+s2g2 1[g${l}w2:${x}b0))g0S${g}`,
sPI=`g0g12w1:qg0G6<Ig0S6)g0G7<Ig0S7)g0G8<Ig0S8)g0@ar4:512<I@ag0w4:512)g0@br4:512<I@bg0w4:512)`,
cA=`g9 9{I@a@kg21g9c10j1@b@lg21g9c10j1)`,pR=`G2IR)G3G4>IR)G4g0-1-s9`,z='g22g23',y='g22g24';
W=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from([0,97,115,109,1,0,0,0,
...sc(1,[8,...'3100618081100141'.match(/../g).flatMap(t=>[96,...tI(+t[0]),...tI(+t[1])])]),
...sc(2,[1,1,101,1,109,2,0,...le(1024)]),...sc(3,[11,0,2,1,3,4,5,6,6,6,0,7]),
...sc(6,[12,...Array(12).fill([127,1,65,0,11]).flat()]),
...sc(7,[7,...[...'bslwafh'].flatMap((n,i)=>[1,n.charCodeAt(),0,i?i+3:0])]),
...sc(10,[11,...[
as(19,lp(3,nf,`g3qgg0{I0s4@pg3 548*+s6`+lp(5,2187,`g6g5 2]+r1g5 3&1[]3&g1=Ig4 1[g5w2:Bg4 1+s4)`)+`g4 0>I`+lp(8,18,`g3 18*g8+dft9 4]t10 548*@p+s11g9 15&s13g10hAs14`+lp(15,'g4',`g15hB18*g8+ht4[g13+hvs16${sP('g16')}g14 1!I1s19BLg19 16}j1g14 1g19[&Ig16 4[g19+hvs21${sP('g21')}))g19 1+s19b0))))`))+`))`)+`0`),
as(10,`g1 2}IG0 1+S0G0G1}I1S2 0R))g1~Ig3g4|g5|~R)g1 1-s6g2dRs7g3 18*s9g4 10*s10g5 10*s11g6~I${bm(7,8,`g11g8+qE~Ig9g8qS+hC~Ig10g8+he~Ig0g8qSw1:q1R)))`)}0R)${bm(7,8,`Bg11g8+qEs14g9g8qSt15+hCt12 24*g14+qPg6>j0g10g8+het13 24*g14+qQg6>j0g0g15w1:qg0 1+g6g15 3/g12g13g14c1I1R)G2I0R))`)}0`),
as(14,`G3s0G4g0-t1 0<IR)G6s2g2hVs4g2hWs5BLg2g0}j1g2qqs3g4 18*g3+hCs4g5 18*g3+hDs5g2 1+s2g2 1[g4w2:Vg2 1[g5w2:Wb0))g0S6g4 24*g5+qPt13g1>IR)${uL(7,'X','u',6)}${uL(8,'Y','d',7)}g6 24*g7 24%+t8 24*g5+qQs12g13g12>?g13Eg12)t11g1>IR)g0~?6Eg0 1-qq3/)s10BLg11g1>j1g0g11g10g4g8g5c1Ig0g11+t2S5g2 1-S4${lp(3,'g2','g3g3qqw1:r')}R)G2IR)g11 1+s11b0))`),
as(20,`G0 1+S0G0G1}I1S2R)g1 1-s8g2 1-s9g0 1+s21g4 18*s13g8~Ig6dxg5 7*g3+do&s10${bm(10,11,`Bg13g11+df4]j0g5 18*g11+qis12${sPI}${cA}c2${pR})`)}R)g6 18*s14@mg0 9[+s22 0s23g0~?262143 0 1-G11[&Eg3dn)s10${bm(10,12,`Bg5 18*g12+qjs11g14g11+hts18g8 5{Ig18qwg8>j1)g13g11+dft15 4]t16qgg8>j0g15 15&s17g18 4[g17+hvs19${z}+t26g12w1g26g17w1:32${z} 1[+g19w2:128${z} 2[+t26g16w4:256g26@pg16 548*+g19 2]+w4:384g23 1+s23)`)}`+lp(24,'g23',`${y}+${y} 2[+r4:384r1w1:64`)+`@hg7 2[+s25`+lp(24,'g23',`B${y} 1[+r2:128s19${y}+t26r1:64g19 3&1[]3&g25+r1t20g8>j0g26r1s12g26r1:32s17${y} 2[+r4:256s16${sPI}${cA}g21g8g9g12 3/g16g5 4[g17+qsg19g20c3${pR})g0~IG2~I${y}+r1 1+S11))`)),
as(0,`g0S3g1g2-S4g7S11 0S2 0S5 0S6 0S7 0S8@a0w4:512@b0w4:512g0~Ig3g5|~Ic2)E0g0G4 6g3g4g5g6c3)G5`),
...['g0S1 0S2','G0','G2','G11'].map(x=>as(0,x)),
as(9,`0s3BLg0g1|~j1g3g0qg+g2>Ig2 1+R)${p2('g0','g1')}t4~?2Eg4 1-)s4 0s6g0 18*s10g1 18*s11`+lp(5,18,`g10g5+dft7 4]s8g11g5+ht4[g7 15&+hvs9${p2('g8','g9')}g4=Ig8s0g9s1g3 1+s3 1s6b2)`)+`g6~I10R)g3 10}I10R)b0))g3`),
as(10,`g0r4:512s4g4 2[g0+t13r4s6g13r4:128s7g13r4:256s8g13r4:384s9BLg4g2}j1g4qqs5g1g7 18*g5++r1s10g6 18*g10+dft11 4]s6g8 18*g10+hts12g4 1+g2=Ig6qgg3>I1R)g3 5{Ig12qwg3>I1R)))g12 4[g11 15&+hvs8g9 2[${p2('g6','g8')}+qhs9g7 4[g11 15&+qss7g4 1+s4g4 2[g0+t13g6w4g13g7w4:128g13g8w4:256g13g9w4:384g0g4w4:512b0))g9g3>`)
].flatMap(f=>[...le(f.length),...f])])])),{e:{m:mem}}).exports;
for(d=0;d<9;d++)W.b(d,d%3,(d+1)%3);
for(i=O.p>>2,j=(O.p+nf*548)>>2;i<j;i++)u=G[i],G[i]=u^((u&u>>>1&1431655765)<<1);
}

let c0=Z(64),c1=Z(64),e0=Z(96),e1=Z(96),m0=Z(8),
cx=(cp,co,ep,eo,cO,eO,ai)=>{let a=AC[ai],b=AC[1-ai],e=AE[ai],f=AE[1-ai],r=mk(),i=0,u,v;for(;i<8;i++)u=a[i],v=b[cp[cO+(u/3|0)]],r[0][i]=v/3|0,r[1][i]=(co[cO+(u/3|0)]+6-v%3-u%3)%3;for(i=0;i<12;i++)u=e[i],v=f[ep[eO+(u>>1)]],r[2][i]=v>>1,r[3][i]=eo[eO+(u>>1)]^(u^v)&1;return r},
p1=(co,ep,eo,cO,eO,md)=>{let sl=0,x=0,fl=0,tw=0,k=12;for(;k--;)ep[eO+k]>=8&&(sl+=K[(11-k)*6+ ++x]);for(k=0;k<11;k++)fl=fl<<1|eo[eO+k];let f=R[sl<<11|fl],fs=f>>>4;if(B[O.g+fs]>md)return;let sy=f&15;for(k=0;k<7;k++)tw=tw*3+co[cO+k];tw=H[(O.v>>1)+tw*16+sy];let h=W.h(fs,tw,md);return h>md?0:[fs,sy,tw,h]},
Y=[0,10,0,1,9,.1,0,11,.3,1,10,.35,2,9,.4,3,8,.5,0,12,.7,1,11,.75,2,10,.8,3,9,.85,4,8,.92,2,11,1.5,3,10,1.6,1,12,1.7,0,13,1.9,2,12,2.5,3,11,2.7,1,13,3,0,14,3.3,2,13,4.3,3,12,4.6,1,14,4.9,0,15,5.3],
rB=(j,L,d0,d1)=>{
let[cc,ax,iv]=j.b[j.x],u=O.a>>2,v=O.b>>2,S=d0==d1,lc=0;
[c0,c1,e0,e1].map((a,i)=>a.set(cc[i]));
(function dfs(d,lf){
if(j.d||W.a())return;
if(d==L){
let x=lc++;if(x<j.k)return;let r=j.l-1-L,X=d1<r?d1:r,c=d*8,e=d*12,a0,a1,a2,t,k,gA=i=>(t=cx(c0,c1,e0,e1,c,e,i),p1(t[1],t[2],t[3],0,0,r));
if(X<d0||!(a0=p1(c1,e0,e1,c,e,X))||!(a1=gA(0))||!(a2=gA(1)))return void(j.k=x+1);
let s=e0.subarray(e,e+12);H[O.V>>1]=p8(c0.subarray(c,c+8));H[O.W>>1]=g4(s,8,1);H[O.X>>1]=g4(s,0,0);H[O.Y>>1]=g4(s,4,0);
for(k=0;k<4;k++)G[u+k*32]=a1[k],G[v+k*32]=a2[k];
for(let q=d0>a0[3]?d0:a0[3];q<=d1&&q+L<j.l&&!j.d&&!W.a();q++){
let l=W.s(q,j.l-1,L,a0[0],a0[1],a0[2],a0[3],S?j.f:0);
if(l>0){let n=l+L,sb=ax?18-ax:0,cd=[];for(k=0;k<n;k++){let p=iv?n-1-k:k,m=p<l?B[O.r+p]:m0[L-1-p+l];cd[k]=T[(iv?(m/3|0)*3+2-m%3:m)*18+sb]}cd=sp(cd);if(cd.length<j.l){j.s=cd;j.l=cd.length;if(j.l<=14||j.l<=j.q)j.d=1}}
if(W.a()){if(S)j.f=W.f();break}if(S)j.f=0}
if(!W.a())j.k=x+1,j.f=0;return}
let F0=d==L-1,pc=d*8,nc=pc+8,pe=d*12,ne=pe+12,m=0,f,i,k,o;
for(;m<18;m++){
f=m/3|0;if((F0&&(77463>>m&1))||(lf!=6&&(lf==f||lf==f-3)))continue;
let[b0,b1,b2,b3]=D[m];
for(i=0;i<8;i++)k=c0[pc+i],o=b1[k]+c1[pc+i],c0[nc+i]=b0[k],c1[nc+i]=o>=3?o-3:o;
for(i=0;i<12;i++)k=e0[pe+i],e0[ne+i]=b2[k],e1[ne+i]=b3[k]^e1[pe+i];
m0[d]=m;dfs(d+1,f);if(j.d||W.a())return}})(0,6);return!W.a()},
rC=(j,ch)=>{let lim=W.w()+ch,z=_=>j.x=j.k=j.f=0;W.l(lim);while(!j.d&&j.t<69&&W.w()<lim){let L=Y[j.t],b=Y[j.t+1],a=b<=(L<1?10:L<3?9:8)?0:b;if(L==4&&j.l<=17){j.t+=3;z();continue}while(j.x<6&&!j.d&&W.w()<lim){if(!rB(j,L,a,b))return;j.x++;j.k=j.f=0;if(j.x==3&&(b==j.m[L]+1||(!a&&b>j.m[L]))){j.m[L]=b;let mn=99,k=0;for(;k<5;k++)j.m[k]<mn&&(mn=j.m[k]),mn>=0&&mn+k+2>j.q&&(j.q=mn+k+2);if(j.l<=14||j.l<=j.q)j.d=1}}if(j.x>=6)j.t+=3,z()}if(j.t>=69)j.d=1},
{MAKEFUN_INPUT_DIR:IN='/input',MAKEFUN_OUTPUT_DIR:OU='/output'}=process.env,
J=fs.readdirSync(IN).sort().map(i=>{let o=fF(fs.readFileSync(IN+'/'+i+'/cube.txt','utf8').trim()),b=[],q=0,sv=ok(o);for(let v=0;v<2;v++)for(let a=0;a<3;a++){let c=a?cx(o[0],o[1],o[2],o[3],0,0,a-1):o,u=v?inv(c):c;b.push([u,a,v]);if(!v){let z=p1(u[1],u[2],u[3],0,0,12);z&&z[3]>q&&(q=z[3])}}return{i,b,s:sv?[]:null,l:sv?0:23,q,d:sv?1:0,t:0,x:0,k:0,f:0,m:[-1,-1,-1,-1,-1]}});
for(let j of J){if(j.d)continue;let e=W.w()+6e4;while(!j.d&&j.t<18&&W.w()<e)rC(j,e-W.w());while(!j.s&&!j.d)j.l=25,rC(j,5e5)}
for(let g=l=>l>18?6.5:l>17?4.5:l>16?1.5:l>15?.5:-5;W.w()<105e5;){let bt,bp=1e9;for(let j of J){if(j.d||j.t>=69){j.d=1;continue}let p=Y[j.t+2]+j.x*.01-g(j.l);if(p<bp||(p==bp&&bt&&j.i<bt.i))bp=p,bt=j}if(!bt)break;rC(bt,7e5<105e5-W.w()?7e5:105e5-W.w())}
for(let j of J)fs.mkdirSync(OU+'/'+j.i,{recursive:true}),fs.writeFileSync(OU+'/'+j.i+'/solution.txt',(j.s??[]).map(m=>F[m/3|0]+['','2',"'"][m%3]).join(' ')+'\n');
