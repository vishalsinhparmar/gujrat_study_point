import {BookOpen, Brain, ClipboardCheck, FileText, Landmark, Newspaper} from 'lucide-react';
import {getTranslations} from 'next-intl/server';
import {Container, SectionHeading, StatusBadge} from '@gsp/ui';
import {homeContent} from '@/content/home';
import {homeLinks, publicCopy} from '@/content/public';
import {SiteFooter} from './site-footer';
import {SiteHeader} from './site-header';

const resourceIcons = [Newspaper, Brain, FileText, BookOpen, ClipboardCheck, Landmark];

export async function Homepage({locale}: {locale: 'gu' | 'en'}) {
  const t = await getTranslations();
  const content = homeContent[locale];
  const link = (path: string) => `/${locale}${path}`;
  const labels = locale === 'gu'
    ? {position: 'પદ / ભરતી', department: 'વિભાગ', vacancies: 'જગ્યા', qualification: 'લાયકાત', deadline: 'અંતિમ તારીખ', status: 'સ્થિતિ'}
    : {position: 'Position / recruitment', department: 'Department', vacancies: 'Vacancies', qualification: 'Qualification', deadline: 'Deadline', status: 'Status'};

  return (
    <>
      <SiteHeader locale={locale} active="home"/>
      <section className="latest-strip" aria-label={t('home.latest')}><Container className="latest-inner"><span className="latest-title">{t('home.latest')}</span>{content.latest.map((item, index) => <a className="latest-item" href={link(homeLinks.latest[index])} key={item}>{item}</a>)}</Container></section>
      <main className="main" id="main" tabIndex={-1}><Container>
        <section className="editorial-grid" aria-labelledby="featured-title">
          <article className="featured-layout">
            <div className="featured-art" aria-hidden="true"><div className="art-document"><div className="art-kicker"/><div className="art-line"/><div className="art-line"/><div className="art-line short"/><div className="art-line"/><div className="art-stamp">{t('fixture.label')}</div></div></div>
            <div className="featured-copy"><p className="eyebrow">{content.featured.category}</p><h1 id="featured-title"><a href={link(homeLinks.feature)}>{content.featured.title}</a></h1><p className="summary">{content.featured.summary}</p><div className="meta"><span>{content.featured.date}</span><span>·</span><span>{content.featured.readTime}</span></div></div>
          </article>
          <aside className="side-updates" id="updates"><h2>{t('home.important')}</h2>{content.updates.map((item, index) => <article className="update-card" key={item.title}><a href={link(homeLinks.updates[index])}><div><h3>{item.title}</h3><p>{item.meta} · {t('fixture.label')}</p></div><span className="arrow" aria-hidden="true">›</span></a></article>)}</aside>
        </section>

        <div className="ad-slot" aria-label={t('home.ad')}>{t('home.ad')}</div>

        <section className="content-section" id="jobs">
          <SectionHeading eyebrow={t('fixture.label')} title={t('home.jobs')} action={<a className="public-link" href={link('/jobs')}>{t('actions.all')}</a>}/>
          <div className="table-scroll"><table className="recruitment-table"><thead><tr><th>{labels.position}</th><th>{labels.department}</th><th>{labels.vacancies}</th><th>{labels.qualification}</th><th>{labels.deadline}</th><th>{labels.status}</th></tr></thead><tbody>{content.jobs.map((job, index) => <tr key={job.title}><td data-label={labels.position}><a className="public-link" href={link(`/jobs/${homeLinks.jobs[index]}`)}>{job.title}</a></td><td data-label={labels.department}>{job.department}</td><td data-label={labels.vacancies}>{job.vacancies}</td><td data-label={labels.qualification}>{job.qualification}</td><td data-label={labels.deadline}>{job.deadline}</td><td data-label={labels.status}><StatusBadge tone="neutral">{job.status}</StatusBadge></td></tr>)}</tbody></table></div>
        </section>

        <section className="content-section" id="resources">
          <SectionHeading eyebrow={t('home.newsletter')} title={t('home.resources')}/>
          <div className="resource-grid">{content.resources.map((resource, index) => {
            const Icon = resourceIcons[index];
            const path = homeLinks.resources[index];
            return <article className="resource-card" key={resource.title}>
              <Icon className="resource-icon" size={24} aria-hidden="true"/>
              <h3>{path ? <a className="public-link" href={link(path)}>{resource.title}</a> : resource.title}</h3>
              <p>{resource.description}</p>
            </article>;
          })}</div>
        </section>

        <div className="two-column">
          <section className="content-section" id="employees"><SectionHeading title={t('home.employee')}/><div className="story-list">{content.employee.map((item, i) => <article className="story" key={item.title}><div><h3><a className="public-link" href={link(`/employees/${homeLinks.employees[i]}`)}>{item.title}</a></h3><p>{item.meta} · {t('fixture.label')}</p></div></article>)}</div></section>
          <section className="content-section" id="schemes"><SectionHeading title={t('home.schemes')}/><div className="story-list">{content.schemes.map((item, i) => <article className="story" key={item.title}><div><h3><a className="public-link" href={link(`/schemes/${homeLinks.schemes[i]}`)}>{item.title}</a></h3><p>{item.meta} · {t('fixture.label')}</p></div></article>)}</div></section>
        </div>
        <p className="public-related"><a className="public-link" href={link('/articles')}>{publicCopy[locale].labels.allArticles}</a></p>
      </Container></main>
      <SiteFooter locale={locale}/>
    </>
  );
}
