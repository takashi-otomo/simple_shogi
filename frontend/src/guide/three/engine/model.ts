import { LoadingManager, Mesh, type Group, type Object3D } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { ModelFiles } from '../models'
import type { Morphs } from './Performer'

const loaded = new Map<string, Promise<Group>>()

/** モデルを読む。一度読んだ人物は、交代しても読み直さない */
export function loadModel(files: ModelFiles): Promise<Group> {
  const entry = files['model.gltf']
  const kept = loaded.get(entry)
  if (kept) return kept
  // 絵や頂点のファイルは、ビルドで名前が変わる。モデルの中の名前を、配るときの URL に直す
  const manager = new LoadingManager()
  manager.setURLModifier((url) => files[url.split('/').at(-1)!] ?? url)
  const loading = new GLTFLoader(manager)
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(entry)
    .then(({ scene }) => scene)
  loaded.set(entry, loading)
  // 読めなかったときは、次に出すときに読み直す
  loading.catch(() => loaded.delete(entry))
  return loading
}

export const meshesOf = (model: Object3D): Mesh[] => {
  const meshes: Mesh[] = []
  model.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object)
  })
  return meshes
}

/** 顔の形を付ける */
export function applyMorphs(meshes: readonly Mesh[], morphs: Morphs) {
  for (const { morphTargetDictionary: names, morphTargetInfluences: levels } of meshes)
    if (names && levels)
      for (const [name, i] of Object.entries(names)) levels[i] = morphs[name] ?? 0
}
