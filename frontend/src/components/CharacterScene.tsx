/** 人物の演出（#490）。飾りなので読み上げず、押しても下の画面に届く */
import type { CSSProperties } from 'react'
import type { CpuCharacter } from '../domain/cpu/character'
import { characterText } from '../presentation/cpuCharacters'
import { sceneImage, type SceneView } from '../presentation/sceneImages'
import { SCENE_MS, type SceneKind } from '../presentation/scenes'
import you from '../assets/scenes/you.svg'
import './CharacterScene.css'

export function CharacterScene({ character, kind }: { character: CpuCharacter; kind: SceneKind }) {
  const { name } = characterText(character)
  const image = (view: SceneView) => (
    <img className={`scene__${view}`} src={sceneImage(character, view)} alt="" />
  )
  const word = <b className="scene__word">{name}</b>
  return (
    <div
      className={`scene scene--${kind}`}
      style={{ '--d': `${SCENE_MS[kind]}ms` } as CSSProperties}
      data-scene={kind}
      aria-hidden="true"
    >
      {kind === 'versus' && (
        <>
          <div className="scene__left">
            <img src={you} alt="" />
            <b className="scene__word">あなた</b>
          </div>
          <div className="scene__right">
            {image('front')}
            {word}
          </div>
          <i className="scene__seam" />
          <b className="scene__vs">対</b>
        </>
      )}
      {kind === 'triple' && (
        <>
          {(['back', 'side', 'front'] as const).map((view) => (
            <div key={view} className={`scene__panel scene__panel--${view}`}>
              {image(view)}
            </div>
          ))}
          <b className="scene__word">{name}、参戦</b>
        </>
      )}
      {kind === 'shadow' && (
        <>
          {image('front')}
          <i className="scene__glow" />
          {word}
        </>
      )}
      {kind === 'doors' && (
        <>
          {image('front')}
          <i className="scene__door scene__door--left" />
          <i className="scene__door scene__door--right" />
          {word}
        </>
      )}
      {kind === 'koma' && (
        <>
          <div className="scene__koma">
            <div className="scene__koma-face">
              <b>歩</b>
            </div>
            <div className="scene__koma-face scene__koma-face--rear">
              <div>{image('front')}</div>
            </div>
          </div>
          {word}
        </>
      )}
      {kind === 'leave' && (
        <>
          <div className="scene__walk">
            {image('body-front')}
            {image('body-side')}
            {image('body-back')}
          </div>
          <b className="scene__word">また、指そう</b>
        </>
      )}
      {kind === 'turn' && (
        <>
          <i className="scene__spot" />
          {image('back')}
          {image('side')}
          {image('front')}
          {word}
        </>
      )}
    </div>
  )
}
