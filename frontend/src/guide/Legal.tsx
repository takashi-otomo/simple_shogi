import { SitePolicy, type SitePolicyProps } from '../components/SitePolicy'
import { TermsText } from '../components/TermsText'
import { LEGAL_SECTIONS, sectionId } from './legalSections'

/** 利用規約とサイトポリシーの章 */
export function Legal(policy: SitePolicyProps) {
  return LEGAL_SECTIONS.map(({ id, title }) => (
    <section key={id} id={sectionId(id)} className="guide__section guide__privacy">
      <h3 className="guide__section-title">{title}</h3>
      {id === 'terms' ? <TermsText /> : <SitePolicy {...policy} />}
    </section>
  ))
}
