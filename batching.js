import * as THREE from 'three';

/**
 * Bake static Mesh transforms and merge compatible triangle meshes by material.
 * Each original parent remains intact, preserving visibility/cutaway groups.
 * Instanced/skinned/morph meshes, transparent sorting, custom callbacks and
 * excluded subtrees are left alone. Source geometries/materials are never disposed or modified.
 *
 * `exclude` may contain either meshes or groups. The returned draw/triangle
 * counts describe eligible static meshes; unaffected objects are not included.
 * A merged mesh retains normal Three.js raycasting. userData.sourceRanges maps
 * its face indices back to source mesh IDs and their original triangle indices.
 */
export function mergeStaticMeshes(group, { exclude = new Set() } = {}) {
  const buckets = new Map(), sources = new Map();
  const skipped = {};
  const skip = reason => { skipped[reason] = (skipped[reason] || 0) + 1; };
  const flags = m => [m.visible,m.castShadow,m.receiveShadow,m.frustumCulled,m.renderOrder,m.layers.mask,m.customDepthMaterial?.uuid || '',m.customDistanceMaterial?.uuid || ''].join('|');
  const schema = g => Object.keys(g.attributes).sort().map(name => `${name}:${g.attributes[name].itemSize}`).join('|');
  function visit(object) {
    if(exclude.has(object)){skip('excluded');return;}
    if(object.isMesh) {
      let reason = null;
      const geometry = object.geometry;
      if(object.isInstancedMesh || object.isBatchedMesh) reason='instanced';
      else if(object.isSkinnedMesh) reason='skinned';
      else if(object.children.length) reason='transformParent';
      else if(!geometry?.isBufferGeometry || geometry.isInstancedBufferGeometry || geometry.attributes.position?.itemSize !== 3) reason='unsupportedGeometry';
      else if(Object.values(geometry.morphAttributes || {}).some(a=>a.length)) reason='morph';
      else if((Array.isArray(object.material)?object.material:[object.material]).some(m=>m?.transparent)) reason='transparentSorting';
      else if(object.raycast!==THREE.Mesh.prototype.raycast) reason='customRaycast';
      else if(['onBeforeRender','onAfterRender','onBeforeShadow','onAfterShadow'].some(name=>object[name]!==THREE.Object3D.prototype[name])) reason='renderCallback';
      else if(Object.values(geometry.attributes).some(a=>a.count !== geometry.attributes.position.count || (a.gpuType !== undefined && a.gpuType !== THREE.FloatType))) reason='unsupportedAttribute';
      if(reason) skip(reason);
      else {
        const available = geometry.index ? geometry.index.count : geometry.attributes.position.count;
        const rangeStart = Math.max(0,geometry.drawRange.start || 0);
        const rangeEnd = Math.min(available, rangeStart + geometry.drawRange.count);
        const segments = Array.isArray(object.material) ? geometry.groups.map(g=>({start:g.start,count:g.count,material:object.material[g.materialIndex]})) : [{start:0,count:available,material:object.material}];
        const parts=[];
        for(const segment of segments) {
          const start=Math.max(rangeStart,segment.start),end=Math.min(rangeEnd,segment.start+segment.count);
          const count=Math.floor(Math.max(0,end-start)/3)*3;
          if(!segment.material || count===0) continue;
          parts.push({mesh:object,geometry,material:segment.material,start,count});
        }
        if(parts.length) {
          if(object.matrixAutoUpdate) object.updateMatrix();
          sources.set(object,{parts,matrix:object.matrix.clone()});
          for(const part of parts) {
            const key=[object.parent.uuid,part.material.uuid,flags(object),schema(geometry)].join(':');
            let bucket=buckets.get(key);
            if(!bucket){bucket={parent:object.parent,material:part.material,prototype:object,parts:[]};buckets.set(key,bucket);}
            bucket.parts.push(part);
          }
        } else skip('empty');
      }
    }
    for(const child of [...object.children]) visit(child);
  }
  visit(group);
  const stats={sourceMeshes:sources.size,mergedMeshes:0,removedMeshes:0,retainedMeshes:0,drawCallsBefore:0,drawCallsAfter:0,trianglesBefore:0,trianglesAfter:0,verticesBefore:0,verticesAfter:0,parentGroups:0,skipped};
  for(const [mesh,source] of sources) {
    stats.verticesBefore+=mesh.geometry.attributes.position.count;
    for(const part of source.parts){stats.drawCallsBefore++;stats.trianglesBefore+=part.count/3;}
  }
  const removed=new Set(),parents=new Set();
  const point=new THREE.Vector3(),normalMatrix=new THREE.Matrix3();
  for(const bucket of buckets.values()) {
    const {parts,parent,material,prototype}=bucket;
    if(parts.length===1 && sources.get(parts[0].mesh).parts.length===1) {
      stats.retainedMeshes++;stats.drawCallsAfter++;stats.trianglesAfter+=parts[0].count/3;
      stats.verticesAfter+=parts[0].geometry.attributes.position.count;
      continue;
    }
    const entries=new Map();let vertexCount=0,indexCount=0;
    for(const part of parts) {
      if(!entries.has(part.mesh)) {
        entries.set(part.mesh,{base:vertexCount,geometry:part.geometry,matrix:sources.get(part.mesh).matrix});
        vertexCount+=part.geometry.attributes.position.count;
      }
      indexCount+=part.count;
    }
    const attributeNames=Object.keys(parts[0].geometry.attributes).sort();
    const output={};
    for(const name of attributeNames) output[name]=new Float32Array(vertexCount*parts[0].geometry.attributes[name].itemSize);
    for(const entry of entries.values()) {
      const {base,geometry,matrix}=entry;
      const determinant=matrix.determinant();normalMatrix.getNormalMatrix(matrix);
      for(const name of attributeNames) {
        const input=geometry.attributes[name],array=output[name],size=input.itemSize;
        for(let i=0;i<input.count;i++) {
          const offset=(base+i)*size;
          if(name==='position') {
            point.fromBufferAttribute(input,i).applyMatrix4(matrix);
            array[offset]=point.x;array[offset+1]=point.y;array[offset+2]=point.z;
          } else if(name==='normal') {
            point.fromBufferAttribute(input,i).applyNormalMatrix(normalMatrix);
            array[offset]=point.x;array[offset+1]=point.y;array[offset+2]=point.z;
          } else if(name==='tangent') {
            point.fromBufferAttribute(input,i).transformDirection(matrix);
            array[offset]=point.x;array[offset+1]=point.y;array[offset+2]=point.z;
            if(size>3) array[offset+3]=input.getW(i)*(determinant<0?-1:1);
          } else {
            for(let c=0;c<size;c++) array[offset+c]=input.getComponent(i,c);
          }
        }
      }
    }
    const indices=vertexCount>65535?new Uint32Array(indexCount):new Uint16Array(indexCount);
    const sourceRanges=[];let cursor=0;
    for(const part of parts) {
      const entry=entries.get(part.mesh),flip=entry.matrix.determinant()<0;
      sourceRanges.push({uuid:part.mesh.uuid,name:part.mesh.name,faceStart:cursor/3,faceCount:part.count/3,sourceIndexStart:part.start});
      for(let i=0;i<part.count;i+=3) {
        const at=j=>entry.base+(part.geometry.index?part.geometry.index.getX(part.start+i+j):part.start+i+j);
        indices[cursor++]=at(0);indices[cursor++]=at(flip?2:1);indices[cursor++]=at(flip?1:2);
      }
      removed.add(part.mesh);
    }
    const geometry=new THREE.BufferGeometry();
    for(const name of attributeNames) geometry.setAttribute(name,new THREE.BufferAttribute(output[name],parts[0].geometry.attributes[name].itemSize));
    geometry.setIndex(new THREE.BufferAttribute(indices,1));geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const merged=new THREE.Mesh(geometry,material);
    merged.name=`${parent.name || 'Static geometry'} / ${material.name || 'merged material'}`;
    for(const name of ['visible','castShadow','receiveShadow','frustumCulled','renderOrder','customDepthMaterial','customDistanceMaterial'])merged[name]=prototype[name];
    merged.layers.mask=prototype.layers.mask;
    merged.userData.sourceRanges=sourceRanges;
    merged.userData.staticBatch=true;
    parent.add(merged);parents.add(parent);
    stats.mergedMeshes++;stats.drawCallsAfter++;stats.trianglesAfter+=indices.length/3;stats.verticesAfter+=vertexCount;
  }
  // Never dispose here: source geometries can also be used by unrelated meshes
  // and InstancedMesh seat furniture elsewhere in the auditorium.
  for(const mesh of removed)mesh.parent?.remove(mesh);
  stats.removedMeshes=removed.size;stats.parentGroups=parents.size;
  return stats;
}
