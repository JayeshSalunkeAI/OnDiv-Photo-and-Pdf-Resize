import { SITE } from './site';

export function websiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE.name,
    url: SITE.url + '/',
    description: SITE.description,
    inLanguage: 'en',
    publisher: {
      '@type': 'Organization',
      name: SITE.name,
      url: SITE.url + '/',
      logo: SITE.url + '/favicon.svg',
    },
  };
}

export function webAppSchema(input: {
  name: string;
  description: string;
  path: string;
  features?: string[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: input.name,
    url: SITE.url + input.path,
    description: input.description,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript and WebAssembly',
    inLanguage: 'en',
    isAccessibleForFree: true,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
    featureList: input.features ?? [],
    provider: {
      '@type': 'Organization',
      name: SITE.name,
      url: SITE.url + '/',
    },
  };
}

export function breadcrumbSchema(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: SITE.url + item.path,
    })),
  };
}

export function faqSchema(items: Array<{ q: string; a: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };
}

export function articleSchema(input: {
  headline: string;
  description: string;
  path: string;
  datePublished: string;
  dateModified: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: input.headline,
    description: input.description,
    url: SITE.url + input.path,
    mainEntityOfPage: SITE.url + input.path,
    datePublished: input.datePublished,
    dateModified: input.dateModified,
    inLanguage: 'en',
    author: {
      '@type': 'Organization',
      name: SITE.name,
      url: SITE.url + '/',
    },
    publisher: {
      '@type': 'Organization',
      name: SITE.name,
      url: SITE.url + '/',
      logo: {
        '@type': 'ImageObject',
        url: SITE.url + '/favicon.svg',
      },
    },
    image: SITE.url + SITE.ogImage,
  };
}

export function howToSchema(input: {
  name: string;
  description: string;
  steps: Array<{ name: string; text: string }>;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: input.name,
    description: input.description,
    totalTime: 'PT2M',
    step: input.steps.map((step, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      name: step.name,
      text: step.text,
    })),
  };
}
