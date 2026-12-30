# Turns a board's STEP file (EasyEDA export) into the small file the page reads.
# pip install cadquery-ocp numpy scipy, then: python convert.py board.step ../board.bin
import sys,json,numpy as np
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString
from OCP.XCAFDoc import XCAFDoc_DocumentTool, XCAFDoc_ShapeTool, XCAFDoc_ColorSurf, XCAFDoc_ColorGen, XCAFDoc_Location
from OCP.TDF import TDF_Label
from OCP.collections import Sequence_TDF_Label as TDF_LabelSequence
from OCP.TDataStd import TDataStd_Name
from OCP.TopLoc import TopLoc_Location
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopoDS import TopoDS
from OCP.BRep import BRep_Tool
from OCP.Quantity import Quantity_Color
doc=TDocStd_Document(TCollection_ExtendedString("d"))
r=STEPCAFControl_Reader();r.SetNameMode(True);r.SetColorMode(True)
print(r.ReadFile(sys.argv[1]));print(r.Transfer(doc))
st=XCAFDoc_DocumentTool.ShapeTool_s(doc.Main());ct=XCAFDoc_DocumentTool.ColorTool_s(doc.Main())
def name(l):
    n=TDataStd_Name()
    return n.Get().ToExtString() if l.FindAttribute(TDataStd_Name.GetID_s(),n) else ''
out=[]
def col(shape,lab=None):
    c=Quantity_Color()
    for t in (XCAFDoc_ColorSurf,XCAFDoc_ColorGen):
        if ct.GetColor(shape,t,c): return (round(c.Red(),3),round(c.Green(),3),round(c.Blue(),3))
    if lab is not None:
        for t in (XCAFDoc_ColorSurf,XCAFDoc_ColorGen):
            if ct.GetColor_s(lab,t,c): return (round(c.Red(),3),round(c.Green(),3),round(c.Blue(),3))
def mesh(lab,loc,path,pc):
    sh=st.GetShape_s(lab); base=col(sh,lab) or pc
    # sub label colors
    subs=TDF_LabelSequence(); st.GetSubShapes_s(lab,subs)
    big='Silk' in path or 'Copper' in path
    lite=not big and "Board" not in path
    BRepMesh_IncrementalMesh(sh,0.12 if lite else 0.05,False,0.95 if lite else 0.6,True)
    groups={}
    e=TopExp_Explorer(sh,TopAbs_FACE)
    # solids colors
    fc={}
    from OCP.TopAbs import TopAbs_SOLID
    s=TopExp_Explorer(sh,TopAbs_SOLID)
    while s.More():
        c=col(s.Current())
        if c:
            f=TopExp_Explorer(s.Current(),TopAbs_FACE)
            while f.More(): fc[hash(f.Current())]=c; f.Next()
        s.Next()
    tr=loc.Transformation()
    while e.More():
        f=TopoDS.Face(e.Current()); c=col(f) or fc.get(hash(f)) or base or (.6,.6,.6)
        L=TopLoc_Location(); T=BRep_Tool.Triangulation_s(f,L)
        if T:
            t=tr.Multiplied(L.Transformation())
            P=[]
            for i in range(1,T.NbNodes()+1):
                p=T.Node(i).Transformed(t);P.append((p.X(),p.Y(),p.Z()))
            I=[T.Triangle(i).Get() for i in range(1,T.NbTriangles()+1)]
            if (f.Orientation()==TopAbs_REVERSED)!=t.IsNegative(): I=[(a,c_,b) for a,b,c_ in I]
            g=groups.setdefault(c,[[],[]]); o=len(g[0]); g[0]+=P; g[1]+=[(a+o-1,b+o-1,d+o-1) for a,b,d in I]
        e.Next()
    for c,(P,I) in groups.items(): out.append((path,c,np.array(P,'f4'),np.array(I,'i4')))
def walk(lab,loc,path,pc):
    if st.IsReference_s(lab):
        ref=TDF_Label(); st.GetReferredShape_s(lab,ref)
        l2=loc.Multiplied(st.GetLocation_s(lab)); return walk(ref,l2,path,col(st.GetShape_s(lab),lab) or pc)
    p=path+'/'+name(lab)
    if st.IsAssembly_s(lab):
        cs=TDF_LabelSequence(); st.GetComponents_s(lab,cs)
        for i in range(1,cs.Length()+1): walk(cs.Value(i),loc,p,pc)
    else: mesh(lab,loc,p,pc)
fs=TDF_LabelSequence(); st.GetFreeShapes(fs)
for i in range(1,fs.Length()+1): walk(fs.Value(i),TopLoc_Location(),'',None)
# Pack: one entry per part, triangles by color, positions in 16 bits.
import struct

def unstamp(cs):
    """Hides the logo that EasyEDA prints on every part: loose bits thinner than 0.06 mm, in pure black or white.
    They fill holes in the surface, so they take the color around them instead of being removed."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    from scipy.spatial import cKDTree
    rest={c:[] for c in cs}; bits=[]
    for c,v in cs.items():
        o=0;Ps=[];Is=[]
        for P,I in v: Ps.append(P);Is.append(I+o);o+=len(P)
        P,T=np.concatenate(Ps),np.concatenate(Is)
        if c in ((1.0,1.0,1.0),(0.0,0.0,0.0)):
            _,w=np.unique(P.round(3),axis=0,return_inverse=True); W=w.ravel()[T]
            e=np.concatenate([W[:,:2],W[:,1:]]); n=W.max()+1
            t=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)),directed=False)[1][W[:,0]]
            keep=np.ones(len(T),bool)
            for k in np.unique(t):
                Q=P[T[t==k].ravel()]
                if np.ptp((Q-Q.mean(0))@np.linalg.svd(Q-Q.mean(0),full_matrices=False)[2][2])<0.06: keep[t==k]=False; bits.append((P,T[t==k]))
            T=T[keep]
        if len(T): rest[c].append((P,T))
    rest={c:v for c,v in rest.items() if v}
    if bits:
        at=np.concatenate([P[np.unique(T)] for v in rest.values() for P,T in v]); near=cKDTree(at)
        who=np.concatenate([np.full(len(np.unique(T)),i) for i,v in enumerate(rest.values()) for P,T in v]); names=list(rest)
        for P,T in bits: rest[names[np.bincount(who[near.query(P[np.unique(T)])[1]]).argmax()]].append((P,T))
    return rest
parts={}
for p,c,P,I in out:
    k=p.split('/')[2].split('~')[0]
    parts.setdefault(k,{}).setdefault(c,[]).append((P,I))
buf=bytearray();man=[]
for k,cs in parts.items():
    if k not in ('Board','TopCopper','TopSilkscreen','BottomCopper'): cs=unstamp(cs)
    prim=[];allP=np.concatenate([P for v in cs.values() for P,_ in v]);lo,hi=allP.min(0),allP.max(0)
    for c,v in cs.items():
        Ps=[];Is=[];o=0
        for P,I in v: Ps.append(P);Is.append(I+o);o+=len(P)
        P=np.concatenate(Ps);I=np.concatenate(Is).ravel()
        # used vertices only; drop zero-area triangles
        q=np.round((P-lo)/np.maximum(hi-lo,1e-6)*65535).astype('<u2')
        T=I.reshape(-1,3);a,b,d=P[T[:,0]],P[T[:,1]],P[T[:,2]]
        T=T[np.linalg.norm(np.cross(b-a,d-a),axis=1)>1e-7]
        if not len(T): continue
        u,inv=np.unique(T,return_inverse=True);q=q[u];T=inv.reshape(-1,3)
        wide=len(q)>65535
        while len(buf)%4: buf+=b'\0'
        po=len(buf);buf+=q.tobytes()
        while len(buf)%4: buf+=b'\0'
        io=len(buf);buf+=T.astype('<u4' if wide else '<u2').tobytes()
        prim.append([list(c),po,len(q),io,T.size,int(wide)])
    man.append([k,lo.round(4).tolist(),hi.round(4).tolist(),prim])
j=json.dumps(man,separators=(',',':')).encode()
while len(j)%4: j+=b' '
open(sys.argv[2],'wb').write(struct.pack('<I',len(j))+j+bytes(buf))
