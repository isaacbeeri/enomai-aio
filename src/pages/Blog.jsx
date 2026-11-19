import React from 'react';
import { Sparkles, BookOpen, Clock, ChevronRight, Compass, BrainCircuit, ShieldCheck, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import Footer from '../components/Footer';

export const BLOG_POSTS = [
  {
    id: 'geo-2026-guide',
    slug: 'what-is-generative-engine-optimization-geo',
    title: 'What is Generative Engine Optimization (GEO)? The Complete 2026 Guide to AI Search',
    date: 'August 16, 2026',
    author: 'Isaac Beeri',
    readTime: '8 min read',
    category: 'GEO Fundamentals',
    snippet: 'Learn how generative AI search engines like SearchGPT, Gemini, and Perplexity retrieve, summarize, and cite web sources, and how to optimize your brand for LLM visibility.',
    content: `
      ## The Rise of Generative Engine Optimization (GEO)
      
      For over two decades, Digital Marketing revolved around traditional Search Engine Optimization (SEO). Marketers optimized web pages to match keyword queries, build backlink authority, and rank in blue-link index positions on Google SERPs.

      However, the rapid adoption of **Generative Search Engines**—such as OpenAI SearchGPT, Google Gemini Live, Perplexity AI, Microsoft Copilot, and Claude Search—has fundamentally altered digital discovery. Instead of returning ten blue links, AI search engines construct direct, synthesized answers and cite specific domain sources to validate their claims.

      **Generative Engine Optimization (GEO)** is the discipline of optimizing web domain entities, content formatting, and factual schema data to earn primary citations and top-tier recommendation status in AI-generated answers.

      ### Key Differences: Traditional SEO vs. GEO

      | Metric | Traditional SEO | Generative Engine Optimization (GEO) |
      | :--- | :--- | :--- |
      | **Primary Goal** | Rank #1 on Keyword SERP | Earn Primary AI Citation & Brand Recommendation |
      | **Crawler Engine** | Googlebot Indexer | LLM Retrieval-Augmented Generation (RAG) Scrapers |
      | **Content Structure** | Keyword-dense paragraphs | High-density tables, lists, and structured JSON-LD |
      | **Authority Signal** | PageRank & Backlinks | Off-Page Web Consensus & Factual Grounding |

      ### The 5 Trait Evaluation Framework

      To measure domain readiness for LLM citation, Enomai AIO evaluates websites across five core traits:

      1. **Technical Accessibility**: Ensuring clean HTML5 semantic landmarks, valid JSON-LD schemas, and fast server response times so AI scrapers can parse content without execution blocks.
      2. **Content Snippability**: Structuring definitions, comparative tables, and bulleted key takeaways that RAG pipelines can extract seamlessly.
      3. **Semantic Relevance**: Establishing dense topical coverage that directly satisfies natural language user prompts.
      4. **Topical Authority**: Maintaining deep factual accuracy, verified author credentials, and domain specialization.
      5. **Brand Mentions & Web Consensus**: Monitoring third-party citations, industry reviews, and cross-web consensus that LLMs use to verify brand credibility.
    `
  },
  {
    id: 'how-llms-cite-sources',
    slug: 'how-chatgpt-gemini-claude-cite-web-sources',
    title: 'How ChatGPT, Google Gemini, and Claude Retrieve & Cite Web Sources',
    date: 'August 14, 2026',
    author: 'Isaac Beeri',
    readTime: '6 min read',
    category: 'AI Search Engineering',
    snippet: 'An engineering breakdown of Retrieval-Augmented Generation (RAG) pipelines and how generative search models select domain sources for inline citations.',
    content: `
      ## How RAG Search Systems Process Web Queries

      Generative search assistants do not rely solely on pre-trained model weights. When a user submits a search query, modern AI search platforms execute a multi-step **Retrieval-Augmented Generation (RAG)** pipeline:

      1. **Query Deconstruction & Intent Mapping**: The LLM parses the user prompt into sub-queries and intent vectors.
      2. **Real-Time Web Retrieval**: Scrapers query live search indices (Google, Bing, or custom web indexes) to retrieve top candidate pages.
      3. **Chunking & Vector Embedding**: The retrieved page HTML is stripped into text chunks and converted into dense vector embeddings.
      4. **Semantic Consensus Scoring**: The model compares candidate chunks for factual consistency, schema validity, and domain reputation.
      5. **Synthesized Generation with Inline Citation**: The AI writes a custom response, inserting inline hyperlink footnotes pointing to the most authoritative source chunks.

      ### Optimizing Your Site for RAG Retrievals

      To maximize citation probability in RAG pipelines:
      * Place key conclusions and numerical metrics in the first 200 words of each article.
      * Include structured JSON-LD FAQ or Article schemas on every public URL.
      * Avoid heavy JavaScript execution blocks that prevent headless RAG crawlers from reading main content text.
    `
  },
  {
    id: 'mastering-jsonld-faq-schemas',
    slug: 'mastering-json-ld-faq-schemas-for-ai-featured-snippets',
    title: 'Mastering JSON-LD FAQ Schemas for Zero-Click AI Featured Snippets',
    date: 'August 10, 2026',
    author: 'Isaac Beeri',
    readTime: '7 min read',
    category: 'Technical Schema',
    snippet: 'Step-by-step technical guide to implementing structured JSON-LD FAQ schemas that generative AI crawlers prioritize for zero-click citation answers.',
    content: `
      ## Why JSON-LD Schemas Drive AI Citations

      Large Language Models excel at parsing structured data formats. While unformatted HTML requires complex DOM parsing, **JSON-LD (JavaScript Object Notation for Linked Data)** provides direct machine-readable facts that LLM scrapers consume instantly.

      ### Standard FAQ Page JSON-LD Implementation

      To implement a high-authority FAQ schema, embed the following script block within the \`<head>\` tag of your web page:

      \`\`\`json
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
          {
            "@type": "Question",
            "name": "What is Generative Engine Optimization?",
            "acceptedAnswer": {
              "@type": "Answer",
              "text": "Generative Engine Optimization (GEO) is the practice of structuring website content and factual schemas so that Large Language Models can easily retrieve and cite the domain in AI search results."
            }
          }
        ]
      }
      \`\`\`

      ### Best Practices for Schema Formatting
      * Keep answers direct, factual, and between 40-80 words.
      * Ensure the text in your JSON-LD block exactly mirrors the visible text on the page.
      * Validate all schemas using Google's Rich Results Test tool before deploying to production.
    `
  },
  {
    id: 'eeat-ai-visibility',
    slug: 'eeat-strategies-for-generative-ai-visibility',
    title: 'E-E-A-T Strategies for Generative AI Visibility & Domain Authority',
    date: 'August 05, 2026',
    author: 'Isaac Beeri',
    readTime: '5 min read',
    category: 'Brand Authority',
    snippet: 'How Experience, Expertise, Authoritativeness, and Trustworthiness (E-E-A-T) influence LLM entity resolution and AI recommendation algorithms.',
    content: `
      ## Understanding E-E-A-T in the Age of Generative AI

      Google's **E-E-A-T** guidelines (Experience, Expertise, Authoritativeness, and Trustworthiness) are no longer just human quality rater guidelines—they form the core training dataset criteria for modern generative search models.

      When an AI engine evaluates whether to recommend a software vendor, financial service, or medical domain, it cross-references brand entities across the web to verify authority.

      ### Building Strong Entity Signals
      * **Verified Author Profiles**: Link author names to dedicated bio pages featuring LinkedIn credentials and industry publications.
      * **Organization Schema**: Define a comprehensive \`Organization\` schema with official \`sameAs\` links to social channels and Wikipedia/Wikidata entries.
      * **Web Consensus & Reviews**: Maintain active profiles on third-party review networks (G2, Capterra, Trustpilot) that LLMs crawl for brand sentiment evaluation.
    `
  }
];

export default function Blog() {
  return (
    <div className="min-h-screen bg-[#FAF8FF] dark:bg-[#0D0A1A] text-[#141026] dark:text-slate-100 flex flex-col font-sans">
      <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-[#130F24]/90 backdrop-blur-md border-b border-[#EFEAF8] dark:border-white/10 px-4 sm:px-6 flex items-center">
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Enomai AIO Logo" width="28" height="28" className="w-7 h-7 rounded-lg object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <span className="font-extrabold text-base tracking-tight text-[#141026] dark:text-white">
              Enomai<span className="text-[#8B5CF6]">AIO</span>
            </span>
          </Link>
          <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-[#524C66] dark:text-slate-300">
            <Link to="/" className="hover:text-[#7C3AED] transition-colors">Home</Link>
            <Link to="/help" className="hover:text-[#7C3AED] transition-colors">Docs</Link>
            <Link to="/research/state-of-geo-2024" className="hover:text-[#7C3AED] transition-colors">Research</Link>
            <Link to="/blog" className="text-[#7C3AED] font-semibold">Blog</Link>
          </nav>
          <Link to="/" className="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-xs shadow-sm transition-colors">
            Open Platform
          </Link>
        </div>
      </header>

      <main className="flex-1 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto space-y-10 text-left">

          {/* Header */}
          <div className="text-center space-y-4 border-b border-[#EFEAF8] dark:border-white/10 pb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F4ECFD] dark:bg-purple-900/30 border border-[#E9DDFB] dark:border-purple-700/40 text-[#7C3AED] dark:text-purple-300 text-xs font-bold uppercase tracking-wider">
              <BookOpen className="w-3.5 h-3.5" />
              GEO Insights &amp; Technical Research
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#141026] dark:text-white tracking-tight">
              Generative Engine Optimization Knowledge Hub
            </h1>
            <p className="text-[#524C66] dark:text-slate-400 text-sm sm:text-base max-w-2xl mx-auto">
              Deep-dive research, technical guides, and actionable frameworks for optimizing brand visibility across Gemini, ChatGPT, Claude, and Copilot.
            </p>
          </div>

          {/* Blog Post List */}
          <div className="space-y-5">
            {BLOG_POSTS.map((post) => (
              <article
                key={post.id}
                className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 hover:border-[#C4B5FD] dark:hover:border-purple-500/40 rounded-2xl p-6 shadow-sm transition-all duration-200 group space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6585] dark:text-slate-400">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F4ECFD] dark:bg-purple-900/30 text-[#6D28D9] dark:text-purple-300 border border-[#E9DDFB] dark:border-purple-700/40 font-bold">
                    {post.category}
                  </span>
                  <div className="flex items-center gap-3">
                    <span>{post.date}</span>
                    <span>&bull;</span>
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {post.readTime}</span>
                  </div>
                </div>

                <h2 className="text-xl font-extrabold text-[#141026] dark:text-white group-hover:text-[#7C3AED] transition-colors">
                  <Link to={`/blog/${post.slug}`}>{post.title}</Link>
                </h2>

                <p className="text-sm text-[#524C66] dark:text-slate-300 leading-relaxed">
                  {post.snippet}
                </p>

                <div className="pt-2 flex items-center justify-between">
                  <span className="text-xs text-[#6E6585] dark:text-slate-400">By <strong className="text-[#141026] dark:text-white">{post.author}</strong></span>
                  <Link
                    to={`/blog/${post.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#7C3AED] hover:underline"
                  >
                    Read Full Article <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>

          {/* Back Link */}
          <div className="text-center pt-4">
            <Link to="/" className="text-xs font-bold text-[#7C3AED] hover:underline transition-colors">
              &larr; Return to Enomai AIO Homepage
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
