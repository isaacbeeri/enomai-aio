import test from 'node:test';
import assert from 'node:assert/strict';
import { isWebsiteStructureOrTriviaQA } from './qaService.js';

test('isWebsiteStructureOrTriviaQA flags website structure, navigation, cookie, and trivia meta-questions', () => {
  const rejected = [
    ['What is the website structure of Example Corp?', 'The website uses a top navigation bar with Home, About, and Contact.'],
    ['What pages are on the website?', 'There are pages for Products, Pricing, and Blog.'],
    ['How is the site organized?', 'The navigation menu includes a header menu and footer links.'],
    ['What is in the cookie policy or cookie banner?', 'You can manage cookie settings in the cookie banner.'],
    ['What links are in the footer?', 'Footer links include Privacy Policy and Terms of Use.'],
    ['מה מבנה האתר של החברה?', 'מבנה האתר כולל תפריט ניווט עליון וקישורי פוטר.'],
    ['אילו עמודים יש באתר?', 'האתר כולל עמוד בית, אודות ויצירת קשר.'],
  ];

  for (const [q, a] of rejected) {
    assert.equal(isWebsiteStructureOrTriviaQA(q, a), true, `Expected rejection for: ${q}`);
  }
});

test('isWebsiteStructureOrTriviaQA allows business, operations, management, solutions, and markets Q&As', () => {
  const allowed = [
    ['What industries and markets does Example Corp serve?', 'Example Corp serves enterprise healthcare and financial services across North America and Europe.'],
    ['Who leads the management team and how are operations structured?', 'The company is led by CEO Jane Doe with regional operations hubs in New York and London.'],
    ['What core solutions and services does Example Corp offer?', 'Example Corp provides AI-powered supply chain optimization and predictive maintenance solutions.'],
    ['How does Example Corp support enterprise onboarding and customer operations?', 'Dedicated implementation managers guide enterprise deployments within 30 days.'],
    ['אילו פתרונות ושירותים מציעה החברה ומי קהל היעד שלה?', 'החברה מספקת פתרונות ניהול ותפעול לארגונים בתחומי התעשייה והקמעונאות.'],
  ];

  for (const [q, a] of allowed) {
    assert.equal(isWebsiteStructureOrTriviaQA(q, a), false, `Expected acceptance for: ${q}`);
  }
});
