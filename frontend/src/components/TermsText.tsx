import { TERMS_ARTICLES, TERMS_VERSION } from '../presentation/terms'
import './TermsText.css'

/** 利用規約の全文 */
export function TermsText() {
  return (
    <div className="terms-text">
      <p>{TERMS_VERSION} 版</p>
      <ol>
        {TERMS_ARTICLES.map(({ title, lines }) => (
          <li key={title}>
            <h4>{title}</h4>
            {lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </li>
        ))}
      </ol>
    </div>
  )
}
