import React, { useState, useMemo } from 'react';
import { 
  HelpCircle, 
  Search, 
  BookOpen, 
  ChevronDown, 
  ChevronUp, 
  Compass, 
  BrainCircuit, 
  Layers, 
  KeyRound, 
  History, 
  TrendingUp, 
  Languages,
  Mail,
  MessageSquare,
  ShieldAlert,
  FileCode,
  FileText,
  Download,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  Copy,
  Check,
  Globe,
  ExternalLink,
  Cpu,
  Code,
  Terminal,
  Share2,
  Eye,
  ShieldCheck,
  Zap,
  Info
} from 'lucide-react';

const TRANSLATIONS = {
  english: {
    dir: 'ltr',
    title: "Help & Documentation Center",
    subtitle: "Master the art of Generative Engine Optimization (GEO). Complete guides, technical architecture, and best practices for dominating AI search engines.",
    searchPlaceholder: "Search documentation, features, schemas, or FAQs...",
    languageLabel: "Page Language",
    tocTitle: "Table of Contents",
    sections: {
      platform: {
        title: "1. The Generative Engine Optimization (GEO) Paradigm",
        desc: "Why traditional SEO is no longer enough and how AI search engines evaluate your brand."
      },
      traits: {
        title: "2. The 5-Trait GEO Framework & Google Signals",
        desc: "Deep dive into Technical Accessibility, Snippability, Semantic Relevance, Topical Authority, and Brand Citations."
      },
      journey: {
        title: "3. GEO Journey Audit Guide",
        desc: "End-to-end walkthrough for conducting multi-model audits, knowledge graph grounding, and executive PDF reporting."
      },
      brandSafety: {
        title: "4. Brand Safety Scanner & Hallucination Defense",
        desc: "Probing AI engines against verified ground truth to eliminate data voids, false claims, and competitor substitutions."
      },
      qaWorkspace: {
        title: "5. Fact-Checked Q&A Workspace",
        desc: "Mining high-intent semantic inquiries, 9-language localization, citation locking, and Schema.org FAQPage generation."
      },
      competitive: {
        title: "6. Competitive Track & Share of Voice",
        desc: "Monitoring citation probabilities and displacing competitor references across generative answer engines."
      },
      reports: {
        title: "7. Executive PDF Reports & Audit History",
        desc: "Audit ledger, historical radar tracking, and multi-page UTF-8 executive deliverables."
      },
      developerApi: {
        title: "8. Developer API & CI/CD Automation",
        desc: "Programmatic endpoints to automate website GEO audits and hallucination monitoring."
      },
      faq: {
        title: "9. Frequently Asked Questions (FAQ)",
        desc: "Practical answers to common technical, scoring, and implementation questions."
      }
    }
  },
  spanish: {
    dir: 'ltr',
    title: "Centro de Ayuda y Documentación",
    subtitle: "Domine el arte de la Optimización de Motores Generativos (GEO) y optimice la presencia de su marca en los motores de búsqueda de IA.",
    searchPlaceholder: "Buscar documentación, funciones o preguntas frecuentes...",
    languageLabel: "Idioma de la página",
    tocTitle: "Tabla de Contenidos",
    sections: {
      platform: {
        title: "1. El paradigma de la Optimización para Motores Generativos (GEO)",
        desc: "Por qué el SEO tradicional ya no basta y cómo los motores de IA evalúan su marca."
      },
      traits: {
        title: "2. El marco de 5 rasgos GEO y señales de Google",
        desc: "Análisis de accesibilidad técnica, facilidad de fragmentación, relevancia semántica, autoridad temática y citas."
      },
      journey: {
        title: "3. Guía de Auditoría GEO Journey",
        desc: "Guía completa para auditorías multimodelo, anclaje de grafos de conocimiento e informes PDF ejecutivos."
      },
      brandSafety: {
        title: "4. Brand Safety Scanner y Defensa contra Alucinaciones",
        desc: "Pruebas de modelos de IA contra verdades verificadas para eliminar vacíos de datos y sustitución de competidores."
      },
      qaWorkspace: {
        title: "5. Espacio de Trabajo Q&A Verificado",
        desc: "Generación de consultas semánticas, localización en 9 idiomas y generación de esquemas FAQPage."
      },
      competitive: {
        title: "6. Seguimiento Competitivo y Cuota de Voz",
        desc: "Monitoreo de probabilidades de citación frente a competidores en motores de respuesta generativa."
      },
      reports: {
        title: "7. Informes PDF Ejecutivos e Historial",
        desc: "Registro de auditorías, seguimiento histórico y entregables en PDF con codificación UTF-8."
      },
      developerApi: {
        title: "8. API para Desarrolladores y Automatización",
        desc: "Endpoints programáticos para integrar auditorías en flujos CI/CD."
      },
      faq: {
        title: "9. Preguntas Frecuentes (FAQ)",
        desc: "Respuestas prácticas sobre puntuaciones, esquemas y buenas prácticas."
      }
    }
  },
  french: {
    dir: 'ltr',
    title: "Centre d'Aide & Documentation",
    subtitle: "Maîtrisez l'optimisation pour les moteurs génératifs (GEO) et optimisez la présence de votre marque dans les moteurs de recherche IA.",
    searchPlaceholder: "Rechercher des documents, fonctionnalités ou FAQ...",
    languageLabel: "Langue de la page",
    tocTitle: "Table des Matières",
    sections: {
      platform: {
        title: "1. Le paradigme de l'optimisation pour moteurs génératifs (GEO)",
        desc: "Pourquoi le SEO classique ne suffit plus et comment l'IA évalue votre marque."
      },
      traits: {
        title: "2. Les 5 piliers GEO & Signaux Google",
        desc: "Accessibilité technique, snippabilité, pertinence sémantique, autorité thématique et citations."
      },
      journey: {
        title: "3. Guide d'Audit GEO Journey",
        desc: "Guide complet pour l'audit multi-moteurs, le graphe de connaissances et les rapports PDF."
      },
      brandSafety: {
        title: "4. Brand Safety Scanner & Défense Anti-Hallucinations",
        desc: "Tester les IA contre les faits vérifiés pour éliminer les vides de données et substitutions de concurrents."
      },
      qaWorkspace: {
        title: "5. Espace de travail Q&A vérifié",
        desc: "Questions-réponses sémantiques, localisation en 9 langues et génération de schémas FAQPage."
      },
      competitive: {
        title: "6. Suivi Concurrentiel & Part de Voix",
        desc: "Surveiller les probabilités de citation et devancer les concurrents dans les réponses IA."
      },
      reports: {
        title: "7. Rapports PDF Exécutifs & Historique",
        desc: "Registre d'audits, radar comparatif et documents PDF haute précision."
      },
      developerApi: {
        title: "8. API Développeur & Automatisation CI/CD",
        desc: "Points de terminaison pour automatiser les audits GEO."
      },
      faq: {
        title: "9. Foire Aux Questions (FAQ)",
        desc: "Réponses aux questions courantes sur l'optimisation pour l'IA."
      }
    }
  },
  german: {
    dir: 'ltr',
    title: "Hilfe & Dokumentationszentrum",
    subtitle: "Meistern Sie die Kunst der Generative Engine Optimization (GEO) und optimieren Sie Ihre Markenpräsenz in KI-Suchmaschinen.",
    searchPlaceholder: "Dokumentation, Funktionen oder FAQs durchsuchen...",
    languageLabel: "Seitensprache",
    tocTitle: "Inhaltsverzeichnis",
    sections: {
      platform: {
        title: "1. Das Paradigma der Generative Engine Optimization (GEO)",
        desc: "Warum klassisches SEO nicht mehr ausreicht und wie KI-Modelle Ihre Marke bewerten."
      },
      traits: {
        title: "2. Das 5-Säulen-GEO-Framework & Google-Signale",
        desc: "Technische Zugänglichkeit, Snippability, semantische Relevanz, thematische Autorität und Markenzitate."
      },
      journey: {
        title: "3. GEO Journey Audit Leitfaden",
        desc: "Multi-Modell-Audits, Knowledge-Graph-Verankerung und Executive PDF-Berichte."
      },
      brandSafety: {
        title: "4. Brand Safety Scanner & Halluzinationsabwehr",
        desc: "KI-Modelle gegen verifizierte Fakten prüfen und Datenlücken schließen."
      },
      qaWorkspace: {
        title: "5. Faktengeprüfter Q&A-Arbeitsbereich",
        desc: "Semantische Fragen und Antworten in 9 Sprachen mit Schema.org FAQ-Export."
      },
      competitive: {
        title: "6. Wettbewerbs-Tracking & Share of Voice",
        desc: "Zitierwahrscheinlichkeiten im Vergleich zu Mitbewerbern überwachen."
      },
      reports: {
        title: "7. Executive PDF-Berichte & Audit-Historie",
        desc: "Vollständiges Audit-Journal und mehrseitige PDF-Exporte."
      },
      developerApi: {
        title: "8. Entwickler-API & CI/CD-Automatisierung",
        desc: "Programmatischer Zugriff auf GEO-Scores und Audit-Pipelines."
      },
      faq: {
        title: "9. Häufig gestellte Fragen (FAQ)",
        desc: "Antworten zu technischer Umsetzung, Schemata und Scoring."
      }
    }
  },
  dutch: {
    dir: 'ltr',
    title: "Help & Documentatiecentrum",
    subtitle: "Beheers de kunst van Generative Engine Optimization (GEO) en optimaliseer uw merkaanwezigheid in AI-zoekmachines.",
    searchPlaceholder: "Zoek in documentatie, functies of FAQ's...",
    languageLabel: "Paginataal",
    tocTitle: "Inhoudsopgave",
    sections: {
      platform: {
        title: "1. Het Generative Engine Optimization (GEO) Paradigma",
        desc: "Waarom traditionele SEO niet meer volstaat en hoe AI uw merk beoordeelt."
      },
      traits: {
        title: "2. Het 5-Pijler GEO Framework & Google Signalen",
        desc: "Technische toegankelijkheid, snippability, semantische relevantie, autoriteit en citaten."
      },
      journey: {
        title: "3. GEO Journey Audit Handleiding",
        desc: "Multi-model audits, knowledge graph grounding en PDF rapportages."
      },
      brandSafety: {
        title: "4. Brand Safety Scanner & Hallucinatie Defensie",
        desc: "AI-modellen toetsen aan geverifieerde feiten om data voids te elimineren."
      },
      qaWorkspace: {
        title: "5. Fact-Checked Q&A Werkruimte",
        desc: "Semantische vraag-antwoordparen in 9 talen met FAQPage schema's."
      },
      competitive: {
        title: "6. Concurrentiemonitoring & Share of Voice",
        desc: "Citatiekansen vergelijken met branchegenoten in generatieve antwoorden."
      },
      reports: {
        title: "7. Executive PDF Rapporten & Geschiedenis",
        desc: "Auditregister, historische radar grafieken en complete PDF exports."
      },
      developerApi: {
        title: "8. Ontwikkelaars-API & CI/CD Automatisering",
        desc: "REST-endpoints om GEO-audits te automatiseren."
      },
      faq: {
        title: "9. Veelgestelde Vragen (FAQ)",
        desc: "Antwoorden op vragen over ranking, schema's en audits."
      }
    }
  },
  japanese: {
    dir: 'ltr',
    title: "ヘルプ＆ドキュメントセンター",
    subtitle: "生成AIエンジン最適化（GEO）技術をマスターし、AI検索エンジンにおけるブランドプレゼンスを高めましょう。",
    searchPlaceholder: "ドキュメント、機能、FAQを検索...",
    languageLabel: "言語選択",
    tocTitle: "目次",
    sections: {
      platform: {
        title: "1. 生成エンジン最適化（GEO）のパラダイム",
        desc: "従来のSEOとの違いと、AI検索エンジンがブランドを評価する仕組み。"
      },
      traits: {
        title: "2. 5大GEO特性フレームワークとGoogleシグナル",
        desc: "アクセシビリティ、スニップ性、意味的関連性、トピック権威性、ブランド引用の詳細。"
      },
      journey: {
        title: "3. GEOジャーニー監査ガイド",
        desc: "マルチモデル監査、ナレッジグラフ接地、およびエグゼクティブPDFレポート。"
      },
      brandSafety: {
        title: "4. ブランドセーフティ＆ハルシネーション防御",
        desc: "検証済み事実とAI回答を照合し、データボイドや競合他社への置換を排除。"
      },
      qaWorkspace: {
        title: "5. ファクトチェック済みQ&Aワークスペース",
        desc: "9言語対応、引用ロック、およびSchema.org FAQPage自動生成。"
      },
      competitive: {
        title: "6. 競合トラッキングとシェア・オブ・ボイス",
        desc: "AI検索回答における引用獲得確率を競合他社と比較・監視。"
      },
      reports: {
        title: "7. エグゼクティブPDFレポートと監査履歴",
        desc: "監査元帳、過去レーダーチャート、およびUTF-8多言語PDF。"
      },
      developerApi: {
        title: "8. 開発者向けAPIとCI/CD連携",
        desc: "自動化された監査を実現するRESTエンドポイント。"
      },
      faq: {
        title: "9. よくある質問 (FAQ)",
        desc: "スコアリング、スキーマ配置、および実装に関する回答。"
      }
    }
  },
  mandarin: {
    dir: 'ltr',
    title: "帮助与文档中心",
    subtitle: "掌握生成式引擎优化（GEO）技术，全面提升品牌在人工智能搜索引擎中的可见度与引用率。",
    searchPlaceholder: "搜索文档、功能说明或常见问题...",
    languageLabel: "页面语言",
    tocTitle: "目录导航",
    sections: {
      platform: {
        title: "1. 生成式引擎优化 (GEO) 的核心范式",
        desc: "为什么传统 SEO 不再足够，以及 AI 搜索引擎如何评估您的品牌。"
      },
      traits: {
        title: "2. 5大 GEO 核心特征矩阵与 Google 信号",
        desc: "深入解析技术可访问性、内容易剪辑度、语义相关性、主题权威性及品牌引用。"
      },
      journey: {
        title: "3. GEO 旅程审计全流程指南",
        desc: "多模型交叉验证、知识图谱实体消歧及高管级 PDF 报告。"
      },
      brandSafety: {
        title: "4. 品牌安全扫描仪与 AI 幻觉防御",
        desc: "对比权威基准事实，消除 AI 数据真空与竞品替代风险。"
      },
      qaWorkspace: {
        title: "5. 事实校验问答空间 (Q&A Workspace)",
        desc: "9国语言本地化、引用锁定及 Schema.org FAQPage 自动生成。"
      },
      competitive: {
        title: "6. 竞争追踪与 AI 声音份额 (Share of Voice)",
        desc: "实时监控高意图搜索词下与竞品的 AI 引用率对比与替代策略。"
      },
      reports: {
        title: "7. 高管级 PDF 报告系统与历史台账",
        desc: "历史雷达图对比、多页 UTF-8 导出及标准命名机制。"
      },
      developerApi: {
        title: "8. 开发者 API 与 CI/CD 自动化集成",
        desc: "通过程序化接口自动化执行 GEO 健康检查。"
      },
      faq: {
        title: "9. 常见问题解答 (FAQ)",
        desc: "关于评分标准、结构化数据落地与最佳实践的技术解答。"
      }
    }
  },
  hebrew: {
    dir: 'rtl',
    title: "מרכז תמיכה ותיעוד",
    subtitle: "למדו את אומנות האופטימיזציה למנועי בינה מלאכותית (GEO). מדריכים מקיפים, ארכיטקטורה טכנולוגית ושיטות עבודה מומלצות.",
    searchPlaceholder: "חפש בתיעוד, תכונות או שאלות נפוצות...",
    languageLabel: "שפת הדף",
    tocTitle: "תוכן העניינים",
    sections: {
      platform: {
        title: "1. פרדיגמת ה-GEO (אופטימיזציה למנועי בינה מלאכותית)",
        desc: "מדוע SEO מסורתי כבר אינו מספיק וכיצד מנועי AI מעריכים את המותג שלכם."
      },
      traits: {
        title: "2. מודל 5 התכונות של GEO ואותות גוגל",
        desc: "נגישות טכנולוגית, גזירות תוכן, רלוונטיות סמנטית, סמכות נושאית וציטוטי מותג."
      },
      journey: {
        title: "3. מדריך ביקורת GEO Journey",
        desc: "ביקורת רב-מנועית, עיגון בגרף הידע והפקת דוחות PDF מנהליים."
      },
      brandSafety: {
        title: "4. סורק בטיחות מותג והגנה מפני הזיות AI",
        desc: "בדיקת מודלים אל מול עובדות מאומתות לחיסול חללי מידע והחלפות מתחרים."
      },
      qaWorkspace: {
        title: "5. סביבת עבודה לשאלות ותשובות מאומתות עובדתית",
        desc: "כריית שאילתות סמנטיות ב-9 שפות, נעילת ציטוטים והפקת FAQPage Schema."
      },
      competitive: {
        title: "6. מעקב תחרותי ונתח קול ב-AI",
        desc: "ניטור הסתברויות ציטוט ודחיקת מתחרים בתוצאות חיפוש מבוססות AI."
      },
      reports: {
        title: "7. דוחות PDF מנהליים והיסטוריית פעילות",
        desc: "ספר ביקורות, מעקב רדאר היסטורי ודוחות מרובי עמודים עם תמיכת UTF-8."
      },
      developerApi: {
        title: "8. API למפתחים ואוטומציה ב-CI/CD",
        desc: "נקודות קצה פרוגרמטיות לביצוע ביקורות GEO אוטומטיות."
      },
      faq: {
        title: "9. שאלות נפוצות (FAQ)",
        desc: "תשובות מעשיות לגבי ציונים, סכמות ושיטות הטמעה."
      }
    }
  },
  arabic: {
    dir: 'rtl',
    title: "مركز الدعم والتوثيق",
    subtitle: "أتقن فن تحسين محركات البحث التوليدية (GEO). أدلة شاملة، هندسة فنية، وأفضل الممارسات لتصدر نتائج الذكاء الاصطناعي.",
    searchPlaceholder: "ابحث في المستندات، الميزات، أو الأسئلة الشائعة...",
    languageLabel: "لغة الصفحة",
    tocTitle: "جدول المحتويات",
    sections: {
      platform: {
        title: "1. مفهوم تحسين محركات البحث التوليدية (GEO)",
        desc: "لماذا لم يعد الـ SEO التقليدي كافياً وكيف تقيّم محركات الذكاء الاصطناعي علامتك التجارية."
      },
      traits: {
        title: "2. إطار عمل سمات GEO الخمس وإشارات Google",
        desc: "إمكانية الوصول الفني، قابلية الاقتطاف، الملاءمة الدلالية، سلطة الموضوع، واقتباسات العلامة."
      },
      journey: {
        title: "3. دليل تدقيق رحلة GEO (GEO Journey)",
        desc: "تدقيق متعدد النماذج، ربط الرسم البياني المعرفي، وتقارير PDF التنفيذية."
      },
      brandSafety: {
        title: "4. ماسح أمان العلامة التجارية والدفاع ضد الهلوسة",
        desc: "فحص نماذج الذكاء الاصطناعي ضد الحقائق المعتمدة للقضاء على فجوات البيانات."
      },
      qaWorkspace: {
        title: "5. مساحة عمل الأسئلة والأجوبة المحققة",
        desc: "استخراج الاستفسارات الدلالية، الدعم بـ 9 لغات، وتوليد مخططات FAQPage."
      },
      competitive: {
        title: "6. التتبع التنافسي وحصة الصوت",
        desc: "مراقبة احتمالات الاقتباس واستبدال المنافسين في إجابات الذكاء الاصطناعي."
      },
      reports: {
        title: "7. تقارير PDF التنفيذية وسجل التدقيق",
        desc: "سجل كامل للعمليات، مخططات الرادار التاريخية، وتقارير PDF عالية الدقة."
      },
      developerApi: {
        title: "8. واجهة برمجة التطبيقات (API) والأتمتة",
        desc: "نقاط نهاية برمجية لتضمين عمليات التدقيق في خطوط الإنتاج."
      },
      faq: {
        title: "9. الأسئلة الشائعة (FAQ)",
        desc: "إجابات عملية حول الدرجات والمخططات الهيكلية وأفضل ممارسات التنفيذ."
      }
    }
  }
};

const DETAILED_FAQS = [
  {
    category: "Concepts & Fundamentals",
    q: "What is Generative Engine Optimization (GEO) and how does it differ from traditional SEO?",
    a: "Traditional SEO focuses on reverse-engineering search index ranking algorithms (Google, Bing) using backlinks and keyword frequencies to win clicks to a website. In contrast, Generative Engine Optimization (GEO) optimizes content structure, entity disambiguation, and factual clarity so that Large Language Models (LLMs) such as Google Gemini, OpenAI ChatGPT, Anthropic Claude, and Microsoft Copilot extract, summarize, and explicitly cite your domain as an authoritative source in conversational search answers."
  },
  {
    category: "Concepts & Fundamentals",
    q: "Why are traditional website clicks dropping while AI citations are rising?",
    a: "AI search engines synthesize multi-source answers directly in AI Overviews, SearchGPT, and Copilot chats. Users obtain the answer immediately without necessarily clicking through traditional blue links. To capture traffic and retain brand equity, brands must ensure they are named, recommended, and hyperlinked within the synthesized answer itself."
  },
  {
    category: "Scoring & Methodology",
    q: "How does the Enomai Consensus Scorer work?",
    a: "Enomai AIO queries configured live foundation AI endpoints (Google Gemini, OpenAI GPT-4o, and Anthropic Claude) alongside a deterministic DOM Signal Benchmark. Engine telemetry reports which live APIs succeeded for each run so unavailable engines never skew or pad your GEO Visibility Score (0–100)."
  },
  {
    category: "Scoring & Methodology",
    q: "What do the GEO scores mean (0 to 100)?",
    a: "• 0–50 (Vulnerable): The brand suffers from major Data Voids, missing schemas, or weak entity links. AI engines either omit the brand or substitute competitor recommendations.\n• 50–70 (Moderate Benchmark): The site has basic crawl signals and brand presence, but lacks structured FAQPage data or Knowledge Graph authority.\n• 70–85 (Strong Optimization): Content is cleanly snippable, factually unambiguous, and consistently referenced in conversational summaries.\n• 85+ (Market Leader): The domain is recognized as an authoritative primary source with dominant citation share and zero detected hallucinations."
  },
  {
    category: "Brand Safety & Hallucinations",
    q: "What is an AI Hallucination and a 'Data Void'?",
    a: "An AI hallucination occurs when an LLM generates inaccurate, fabricated, or competitor-slanted information about your company (e.g. false pricing, incorrect locations, or naming a competitor as your product owner). A 'Data Void' is the root cause: an absence of unambiguous, machine-readable structured facts on your domain, forcing the LLM to statistically guess or extrapolate."
  },
  {
    category: "Brand Safety & Hallucinations",
    q: "How does the Brand Safety Scanner protect brand equity?",
    a: "The Scanner extracts authoritative ground truth facts from your website (founding date, pricing models, official services, security certifications) and sends natural consumer probes to Gemini, ChatGPT, and Claude. It flags every divergence, calculates a Brand Safety Index %, and generates instant Schema.org JSON-LD and /llms.txt code snippets to anchor the knowledge vector and eliminate the data void."
  },
  {
    category: "Technical Implementation",
    q: "How do I embed the generated Schema.org JSON-LD code?",
    a: "Copy the JSON-LD script block generated by the GEO Journey, Brand Safety Scanner, or Q&A Workspace, and paste it inside the <head>...</head> or near the closing </body> tag of your website HTML. Validate the deployment using Google's public Rich Results Test Tool (search.google.com/test/rich-results)."
  },
  {
    category: "Technical Implementation",
    q: "What is /llms.txt and why should I publish one?",
    a: "The /llms.txt standard (inspired by robots.txt) provides a standardized, plain-markdown file located at your root domain (e.g. https://yourdomain.com/llms.txt). It provides AI crawlers with canonical facts, product descriptions, pricing tiers, and official entity declarations, drastically improving retrieval fidelity."
  },
  {
    category: "Technical Implementation",
    q: "Why do Google Gemini and ChatGPT scores differ for the same URL?",
    a: "Google Gemini heavily prioritizes structured JSON-LD schemas, Google Knowledge Graph grounding, and official corporate registries. OpenAI ChatGPT places greater weight on broad web-scraped consensus, user-generated discussions (Reddit, forums), and digital PR citations. Enomai AIO tests both so you achieve multi-engine dominance."
  },
  {
    category: "Reports & Auditing",
    q: "How often should I run audits, and what is included in the PDF reports?",
    a: "We recommend running GEO Journey audits weekly and immediately after major site releases or PR campaigns. The downloadable PDF reports are English-standardized, executive-ready multi-page documents rendered with 100% UTF-8 Unicode support, featuring dual Enomai (top-left) and Client Brand (top-right) logos, honest KPI scorecards, 4-metric live Google Search (Serper) + Gemini probe telemetry (with any simulated fallback clearly marked), Brand/Legal readiness gates, and validated Schema.org JSON-LD."
  },
  {
    category: "Account & Tokens",
    q: "How does the Token System and monthly reset operate?",
    a: "Standard accounts receive 5 complimentary monthly tokens, which automatically refresh every 30 days. Running a GEO Journey audit or a Brand Safety scan consumes 1 token. Super Admin accounts enjoy unlimited tokens (999,999) and access to the /admin analytics dashboard."
  }
];

export default function HelpPage() {
  const [lang, setLang] = useState('english');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [expandedFaq, setExpandedFaq] = useState({});
  const [copiedCode, setCopiedCode] = useState(false);

  const t = TRANSLATIONS[lang] || TRANSLATIONS.english;
  const isRTL = t.dir === 'rtl';

  const toggleFaq = (index) => {
    setExpandedFaq(prev => ({ ...prev, [index]: !prev[index] }));
  };

  const handleCopySampleSchema = () => {
    const sample = `<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "What is Enomai AIO?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Enomai AIO is an enterprise Generative Engine Optimization platform auditing brand visibility across AI search engines."
      }
    }
  ]
}
</script>`;
    navigator.clipboard.writeText(sample);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleScrollTo = (id) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Filter FAQs based on search and category
  const filteredFaqs = useMemo(() => {
    let list = DETAILED_FAQS;
    if (selectedCategory !== 'all') {
      list = list.filter(f => f.category === selectedCategory);
    }
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(f => 
      f.q.toLowerCase().includes(q) || 
      f.a.toLowerCase().includes(q) ||
      f.category.toLowerCase().includes(q)
    );
  }, [searchQuery, selectedCategory]);

  return (
    <div className="space-y-10 text-left max-w-7xl mx-auto pb-16 overflow-x-hidden" dir={isRTL ? 'rtl' : 'ltr'}>
      
      {/* ========================================================================= */}
      {/* 1. HERO HEADER & LANGUAGE SELECTOR */}
      {/* ========================================================================= */}
      <div className="glass-panel rounded-3xl p-8 sm:p-10 border border-slate-200 dark:border-white/10 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent relative overflow-hidden shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/20 text-primary text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              Enterprise Knowledge Base & Documentation
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
              {t.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.subtitle}
            </p>
          </div>

          {/* Language selector & Quick Badge */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <div className="flex items-center gap-2.5 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm">
              <Languages className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{t.languageLabel}:</span>
              <select 
                value={lang} 
                onChange={(e) => {
                  setLang(e.target.value);
                  setSearchQuery('');
                }}
                className="bg-transparent text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer pr-2"
              >
                <option value="english" className="bg-white dark:bg-slate-900">English</option>
                <option value="spanish" className="bg-white dark:bg-slate-900">Español</option>
                <option value="french" className="bg-white dark:bg-slate-900">Français</option>
                <option value="german" className="bg-white dark:bg-slate-900">Deutsch</option>
                <option value="dutch" className="bg-white dark:bg-slate-900">Nederlands</option>
                <option value="japanese" className="bg-white dark:bg-slate-900">日本語</option>
                <option value="mandarin" className="bg-white dark:bg-slate-900">简体中文</option>
                <option value="hebrew" className="bg-white dark:bg-slate-900">עברית</option>
                <option value="arabic" className="bg-white dark:bg-slate-900">العربية</option>
              </select>
            </div>
          </div>
        </div>

        {/* Live Search Input */}
        <div className="mt-8 relative max-w-3xl">
          <Search className={`absolute ${isRTL ? 'right-4' : 'left-4'} top-3.5 w-5 h-5 text-slate-400`} />
          <input 
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className={`w-full bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 rounded-2xl py-3.5 ${isRTL ? 'pr-12 pl-4' : 'pl-12 pr-4'} text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all shadow-md`}
          />
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. MAIN GRID: SIDEBAR TOC + CONTENT PANELS */}
      {/* ========================================================================= */}
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        
        {/* Sticky Table of Contents Sidebar (order-1 puts TOC right below search on mobile too) */}
        <div className="lg:col-span-3 min-w-0 space-y-4 lg:sticky lg:top-8 order-1 lg:order-1">
          <div className="glass-panel rounded-2xl p-5 space-y-4 border border-slate-200 dark:border-white/10 shadow-sm">
            <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" />
              {t.tocTitle}
            </h4>
            <nav className="space-y-1.5 text-xs font-semibold">
              {[
                { id: 'section-paradigm', label: t.sections.platform.title, icon: Sparkles },
                { id: 'section-traits', label: t.sections.traits.title, icon: Compass },
                { id: 'section-journey', label: t.sections.journey.title, icon: Cpu },
                { id: 'section-brand-safety', label: t.sections.brandSafety.title, icon: ShieldAlert },
                { id: 'section-qa', label: t.sections.qaWorkspace.title, icon: BrainCircuit },
                { id: 'section-competitive', label: t.sections.competitive.title, icon: Layers },
                { id: 'section-reports', label: t.sections.reports.title, icon: FileText },
                { id: 'section-api', label: t.sections.developerApi.title, icon: Terminal },
                { id: 'section-faq', label: t.sections.faq.title, icon: HelpCircle }
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button 
                    key={item.id}
                    onClick={() => handleScrollTo(item.id)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:text-primary hover:bg-primary/5 transition-all text-left w-full group"
                  >
                    <Icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary shrink-0 transition-colors" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Quick Marketing Metric Card */}
          <div className="bg-primary/5 dark:bg-primary/10 border border-primary/20 rounded-2xl p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider">
              <TrendingUp className="w-4 h-4" />
              <span>Share of Voice Metric</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Every query answered by AI without citing your brand is lost customer acquisition. Enomai AIO audits structured entities and verified passages to strengthen your citable presence across AI answer engines.
            </p>
          </div>
        </div>

        {/* Content Area */}
        <div className="lg:col-span-9 min-w-0 space-y-10 order-2 lg:order-2">

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 1: THE PARADIGM */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-paradigm" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <Sparkles className="w-3.5 h-3.5" />
                Strategic Evolution
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.platform.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Search has entered the generative era. Traditional search engines displayed ten blue links for keyword queries. Today, search engines synthesize natural language answers on the fly, directly answering consumer questions in conversational paragraphs.
              </p>
            </div>

            {/* Infographic Slide 2 */}
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 shadow-lg bg-slate-950/20">
              <img 
                src="/slide-2.png" 
                alt="The New Search Reality: AI Summaries are Reducing Traditional CTR" 
                className="w-full h-auto object-cover max-h-[340px]"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-1.5">
                  <XCircle className="w-4 h-4 text-red-500" /> Traditional SEO Limitations
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Focuses strictly on keyword density, backlink quantities, and SERP positions. Incapable of diagnosing whether an LLM understands your entity or invents competitor answers.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-500/20 space-y-1.5">
                <h4 className="font-bold text-emerald-700 dark:text-emerald-400 text-sm flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Generative Engine Optimization (GEO)
                </h4>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Optimizes knowledge graph grounding, semantic snippet clarity, Wikidata QID linkages, and citation locking so AI models reference your domain as the primary source.
                </p>
              </div>
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 2: 5-TRAIT FRAMEWORK & GOOGLE SIGNALS */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-traits" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <Compass className="w-3.5 h-3.5" />
                Scoring Architecture
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.traits.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Enomai AIO scores your website across 5 core traits evaluated out of 100, combined with 10 Google Technical SEO parameters evaluated out of 10.
              </p>
            </div>

            {/* Infographic Slide 4 */}
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 shadow-lg bg-slate-950/20">
              <img 
                src="/slide-4.png" 
                alt="The Path to AI Visibility: 5-Trait GEO Auditing & Fact-Checked Q&A" 
                className="w-full h-auto object-cover max-h-[340px]"
              />
            </div>

            {/* The 5 Traits Detailed Grid */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-extrabold text-slate-900 dark:text-white text-sm">1. Accessibility</span>
                  <span className="text-[10px] font-bold text-primary px-2 py-0.5 rounded-full bg-primary/10">0-100</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Evaluates whether LLM crawlers (GPTBot, Google-Extended, ClaudeBot) can seamlessly parse your DOM without aggressive JavaScript hurdles or bot-wall blocking.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-extrabold text-slate-900 dark:text-white text-sm">2. Content Snippability</span>
                  <span className="text-[10px] font-bold text-primary px-2 py-0.5 rounded-full bg-primary/10">0-100</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Measures how easily paragraph answers, tables, and micro-headings can be extracted directly into AI Overviews and conversational summaries.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-extrabold text-slate-900 dark:text-white text-sm">3. Semantic Relevance</span>
                  <span className="text-[10px] font-bold text-primary px-2 py-0.5 rounded-full bg-primary/10">0-100</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Calculates high-dimensional vector cosine similarity between target consumer queries and your landing page textual assertions.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-extrabold text-slate-900 dark:text-white text-sm">4. Topical Authority</span>
                  <span className="text-[10px] font-bold text-primary px-2 py-0.5 rounded-full bg-primary/10">0-100</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Audits your declared domain ontology, organization schema hierarchy, corporate tax IDs, and Wikidata disambiguation markers.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-extrabold text-slate-900 dark:text-white text-sm">5. Brand Citations</span>
                  <span className="text-[10px] font-bold text-primary px-2 py-0.5 rounded-full bg-primary/10">0-100</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Quantifies cross-engine recognition frequency across Google Gemini, ChatGPT, Claude, and Copilot for unbranded industry queries.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-violet-50/50 dark:bg-violet-950/20 border border-violet-500/20 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-extrabold text-violet-700 dark:text-violet-300 text-sm">10 Google Parameters</span>
                  <span className="text-[10px] font-bold text-violet-600 px-2 py-0.5 rounded-full bg-violet-500/10">0-10</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Audits DOM depth, Schema validation, Core Web Vitals, HTTPS, H1-H3 structure, meta descriptions, image alt tags, canonicals, and mobile viewport readiness.
                </p>
              </div>
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 3: GEO JOURNEY AUDIT GUIDE */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-journey" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <Cpu className="w-3.5 h-3.5" />
                Comprehensive Audit Engine
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.journey.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                The GEO Journey is the flagship analysis engine. It simulates real-time crawling, evaluates multi-model citations, verifies knowledge graph grounding, and generates prescriptive code solutions.
              </p>
            </div>

            {/* Workflow steps */}
            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md">1</div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Input Target Domain & Live Pre-Flight Inspection</h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Enter any website URL (e.g. <code>stripe.com</code> or <code>mycompany.com</code>). The engine resolves the canonical domain, extracts branding assets, and runs an initial metadata probe.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md">2</div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Multi-Model Consensus Probing (Gemini, ChatGPT, Claude, Copilot)</h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Simulates actual generative search queries across multiple LLM endpoints. Each model rates citation likelihood, semantic proximity, and competitor dominance.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md">3</div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Entity Knowledge Graph & AI Grounding Verification</h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Audits your Schema.org taxonomy, corporate registration/tax IDs, Wikidata QID associations, and declared topics to ensure AI engines do not conflate your brand with generic terms.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md">4</div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Prescriptive Action Items & Ready-to-Deploy Code Snippets</h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Generates exact JSON-LD markup and placement instructions with <em>zero placeholder text</em>, ready to inject directly into your page template.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md">5</div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Download Executive Multi-Page PDF Report</h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Click <strong>Download Report (PDF)</strong> to instantly render an executive multi-page deliverable with exact A4 pagination, radar graphics, and complete UTF-8 Unicode support.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 4: BRAND SAFETY SCANNER & HALLUCINATION DEFENSE */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-brand-safety" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <ShieldAlert className="w-3.5 h-3.5" />
                Hallucination Detection & Mitigation
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.brandSafety.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.sections.brandSafety.desc}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Ground Truth Fact Extraction
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Crawls primary first-party website DOM nodes to extract established operational attributes—official company name, founding year, core offerings, pricing architecture, and executive profiles—forming an authoritative benchmark graph.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" /> Multi-Model Hallucination Probing
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Dispatches natural consumer prompts simultaneously to Google Gemini, OpenAI ChatGPT, and Claude. Every engine output is cross-referenced against your verified ground truth to catch factual drift and ungrounded claims.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-500" /> Competitor Substitution Defense
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Identifies when AI models substitute direct competitors for your target branded queries. Pinpoints exact semantic topics where your domain has an information void that competitors are currently capturing.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <FileCode className="w-4 h-4 text-cyan-500" /> Automated Remediation Deployments
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Generates Schema.org Organization JSON-LD with Wikidata QID disambiguation, sameAs authority links, and crawler-friendly /llms.txt files that eliminate data voids and enforce accurate citation ingestion.
                </p>
              </div>
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 5: FACT-CHECKED Q&A WORKSPACE */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-qa" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <BrainCircuit className="w-3.5 h-3.5" />
                Retrieval-Optimized Content Mining
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.qaWorkspace.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Large Language Models index knowledge in question-and-answer pairs. By embedding fact-checked Q&A schema markups, your website answers consumer inquiries with maximum citability.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <Globe className="w-4 h-4 text-primary" /> 9-Language Localization
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Generate Q&A pairs distributed across English, Spanish, French, German, Dutch, Japanese, Mandarin, Hebrew, and Arabic to capture international AI market share.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" /> Live Search-Grounded Probes & Brand/Legal Gates
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Each Q&A is checked via live <strong>Google Search (Serper) + Gemini</strong> probes measuring four separate signals (<strong>Correct Company</strong>, <strong>Useful Answer</strong>, <strong>Brand Named</strong>, <strong>Domain Cited</strong>) with 3-way alerts (Competitor Alert, Wrong-Company Collision, Information Gap) — any fallback without live search is explicitly labeled <code>SIMULATED</code>. Cross-lingual condition checks, promo claim verification, and duplicate-intent detection gate which items enter <code>Schema.org FAQPage</code> JSON-LD.
                </p>
              </div>
            </div>

            {/* Schema Code Block Example */}
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <FileCode className="w-4 h-4 text-primary" /> Sample Schema.org FAQPage JSON-LD Code
                </span>
                <button
                  onClick={handleCopySampleSchema}
                  className="text-xs font-semibold text-primary hover:text-primary/80 flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/10 transition-colors"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
              <pre className="bg-slate-950 text-emerald-400 p-4 rounded-2xl text-xs font-mono overflow-x-auto border border-white/10 shadow-inner max-w-full">
{`<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "How does Enomai AIO optimize for generative search engines?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Enomai AIO audits 5 core GEO traits, verifies entity knowledge graph grounding, and injects structured FAQPage JSON-LD to secure direct brand citations in Gemini, ChatGPT, and Copilot."
      }
    }
  ]
}
</script>`}
              </pre>
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 6: COMPETITIVE TRACK & SHARE OF VOICE */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-competitive" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <Layers className="w-3.5 h-3.5" />
                Benchmark & Neutrality Tracking
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.competitive.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Monitor your brand's citation probability percentages side-by-side with industry rivals for commercially critical high-intent queries (e.g. "Best cloud security tool", "Top accounting software").
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">Citation Share of Voice</h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Reveals what percentage of simulated AI answers name your brand versus competitors when consumers request recommendations.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">Competitor Displacement</h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Identifies specific attributes where rivals outrank you (e.g. pricing transparency or integration depth) so you can deploy counter-schemas.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">Longitudinal Tracking</h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Tracks how your citation dominance changes over time as AI model snapshot weights and web crawls update.
                </p>
              </div>
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 7: EXECUTIVE PDF REPORTS & AUDIT HISTORY */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-reports" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <FileText className="w-3.5 h-3.5" />
                Client-Ready Deliverables
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.reports.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Every audit conducted on Enomai AIO can be exported as an executive multi-page PDF report. All reports feature pixel-perfect A4 pagination, client logos, timestamped filenames, and complete UTF-8 Unicode support.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <div className="flex items-center gap-2 text-primary font-bold">
                  <Download className="w-4 h-4" />
                  <span>GEO Journey PDF</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  3-page executive audit covering 5 core traits, 10 Google parameters, Knowledge Graph grounding, crawler architecture, and deployable code fixes.
                </p>
                <div className="font-mono text-[10px] text-slate-500 pt-1">
                  <code>[domain]_geo_journey_audit_[date].pdf</code>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <div className="flex items-center gap-2 text-red-500 font-bold">
                  <Download className="w-4 h-4" />
                  <span>Brand Safety PDF</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Multi-page security audit containing ground truth baselines, multi-model probe evaluations, risk assessments, and /llms.txt roadmap.
                </p>
                <div className="font-mono text-[10px] text-slate-500 pt-1">
                  <code>[domain]_brand_safety_audit_[date].pdf</code>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <div className="flex items-center gap-2 text-amber-500 font-bold">
                  <Download className="w-4 h-4" />
                  <span>AI Answer Readiness PDF</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  English-standardized CMO/Brand/Legal audit with dual Enomai + Brand logos, Requested-vs-Delivered 9-language coverage, 4-metric Serper+Gemini probe tables with timestamps &amp; source links, and gated FAQPage JSON-LD.
                </p>
                <div className="font-mono text-[10px] text-slate-500 pt-1">
                  <code>Enomai_AI_Answer_Readiness_[domain].pdf</code>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3">
                <History className="w-5 h-5 text-primary shrink-0" />
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white">Audit History Ledger</h4>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                    Every audit is saved in your account ledger. Review past radar charts and download PDFs anytime from the <strong>History</strong> tab.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 8: DEVELOPER API & CI/CD AUTOMATION */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-api" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <Terminal className="w-3.5 h-3.5" />
                Programmatic Integration
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.developerApi.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Incorporate Enomai AIO directly into your continuous integration workflows, headless CMS publishing hooks, or custom analytics dashboards using our REST API endpoints.
              </p>
            </div>

            <div className="space-y-3">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Code className="w-4 h-4 text-primary" /> Example cURL Request: Run GEO Journey Audit
              </span>
              <pre className="bg-slate-950 text-emerald-400 p-4 rounded-2xl text-xs font-mono overflow-x-auto border border-white/10 shadow-inner max-w-full">
{`curl -X POST https://enomai.com/api/journey/run \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_API_TOKEN" \\
  -d '{"url": "https://example.com"}'`}
              </pre>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <span className="text-[10px] font-bold text-primary uppercase block">POST /api/journey/run</span>
                <span className="text-slate-600 dark:text-slate-400 mt-1 block">Executes 5-trait audit and returns consensus scores.</span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <span className="text-[10px] font-bold text-primary uppercase block">POST /api/brand-safety/audit</span>
                <span className="text-slate-600 dark:text-slate-400 mt-1 block">Tests baseline facts against LLMs for hallucinations.</span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <span className="text-[10px] font-bold text-primary uppercase block">POST /api/qa/generate</span>
                <span className="text-slate-600 dark:text-slate-400 mt-1 block">Generates fact-checked Q&As and FAQPage schema.</span>
              </div>
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 9: EXPANDED & CATEGORIZED FAQS */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-faq" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <HelpCircle className="w-3.5 h-3.5" />
                Frequently Asked Questions
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.faq.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Detailed answers to common technical, scoring, implementation, and account questions.
              </p>
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap gap-2 pt-1">
              {[
                { id: 'all', label: 'All Questions' },
                { id: 'Concepts & Fundamentals', label: 'Concepts & Fundamentals' },
                { id: 'Scoring & Methodology', label: 'Scoring & Methodology' },
                { id: 'Technical Implementation', label: 'Technical Implementation' },
                { id: 'Reports & Auditing', label: 'Reports & Auditing' },
                { id: 'Account & Tokens', label: 'Account & Tokens' }
              ].map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    selectedCategory === cat.id
                      ? 'bg-primary text-white shadow-md shadow-primary/20'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Accordion FAQ Items */}
            <div className="space-y-3 pt-2">
              {filteredFaqs.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-xs italic">
                  No matching questions found for "{searchQuery}".
                </div>
              ) : (
                filteredFaqs.map((faq, idx) => {
                  const isExpanded = !!expandedFaq[idx];
                  return (
                    <div 
                      key={idx} 
                      className={`glass-panel rounded-2xl border transition-all duration-200 overflow-hidden ${
                        isExpanded ? 'border-primary/40 shadow-md' : 'border-slate-200 dark:border-white/5'
                      }`}
                    >
                      <button 
                        onClick={() => toggleFaq(idx)}
                        className="w-full p-5 flex items-center justify-between text-left gap-4 hover:bg-slate-100/40 dark:hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">
                            {faq.category}
                          </span>
                          <span className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                            {faq.q}
                          </span>
                        </div>
                        <div className="p-1 rounded-lg bg-slate-100 dark:bg-slate-900 text-slate-500 shrink-0">
                          {isExpanded ? <ChevronUp className="w-4 h-4 text-primary" /> : <ChevronDown className="w-4 h-4" />}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-5 pb-5 pt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-white/5 animate-fade-in whitespace-pre-line">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

        </div>

      </div>

      {/* ========================================================================= */}
      {/* FOOTER & SUPPORT CONTACTS */}
      {/* ========================================================================= */}
      <footer className="mt-16 pt-8 pb-4 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 w-full">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-primary flex items-center justify-center font-black text-white text-xs shadow-md shadow-primary/25">E</div>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Enomai AIO • Enterprise GEO Intelligence</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <a href="mailto:isaacb@teddybear.today" className="hover:text-primary transition-colors flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5" />
            <span>isaacb@teddybear.today</span>
          </a>
          <a href="https://wa.me/19406042799" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" />
            <span>WhatsApp Direct Support</span>
          </a>
        </div>
        <p className="text-[10px] text-slate-400 dark:text-slate-600">
          &copy; 2026 Enomai AIO. All rights reserved.
        </p>
      </footer>

    </div>
  );
}
