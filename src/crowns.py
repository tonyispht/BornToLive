#!/usr/bin/env python3
"""Paints the forest canopy as seen from afar: slope in red and green, light and hue in blue. usage: crowns.py <art folder>"""
import numpy as np, cv2, sys
r=np.random.default_rng(4); T=1024; H=np.zeros((T,T),np.float32); V=np.zeros((T,T),np.float32)
def dome(x,y,R,h,v):
    k=int(R*1.25)|1; yy,xx=np.mgrid[-k:k+1,-k:k+1].astype(np.float32); a=np.arctan2(yy,xx); ph=r.uniform(0,6.28,4); w=R*(1+.10*np.sin(3*a+ph[0])+.08*np.sin(5*a+ph[1])+.06*np.sin(9*a+ph[2])); d=np.hypot(xx,yy)/w; z=h*np.sqrt(np.clip(1-d*d,0,1))*(d<1)
    I=np.ix_((np.arange(-k,k+1)+y)%T,(np.arange(-k,k+1)+x)%T); m=z>H[I]; H[I]=np.where(m,z,H[I]); V[I]=np.where(m&(d<1),v,V[I])
for i in range(520): R=r.uniform(26,64); dome(r.integers(T),r.integers(T),R,R*r.uniform(.75,1.15)+r.uniform(0,18),r.random())
base=H.copy()
for i in range(26000):   # clumps of leaves on every crown
    x,y=r.integers(T),r.integers(T); R=r.uniform(2.5,8); k=int(R)+1; yy,xx=np.mgrid[-k:k+1,-k:k+1].astype(np.float32); d2=(xx*xx+yy*yy)/R/R; I=np.ix_((np.arange(-k,k+1)+y)%T,(np.arange(-k,k+1)+x)%T); H[I]=np.maximum(H[I],np.where(d2<1,base[y,x]+R*.75*np.sqrt(np.clip(1-d2,0,1)),0))
P=np.tile(H,(3,3)); g=lambda s:cv2.GaussianBlur(P,(0,0),s)[T:2*T,T:2*T]
ao=np.clip(.5+(H-g(26))/70,0,1)*.7+np.clip(.5+(H-g(5))/16,0,1)*.3
S=g(.9); gx=(np.roll(S,-1,1)-np.roll(S,1,1))/2; gy=(np.roll(S,-1,0)-np.roll(S,1,0))/2
B=np.clip(ao*(.80+.4*V),0,1); o=np.dstack([np.clip(.5+gx*.28,0,1),np.clip(.5+gy*.28,0,1),B]); cv2.imwrite(sys.argv[1]+'/crowns.png',(o[...,::-1]*255+.5).astype(np.uint8))
