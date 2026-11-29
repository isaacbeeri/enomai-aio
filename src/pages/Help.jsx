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
    subtitle: "Master Generative Engine Optimization (GEO). Complete guides for multi-model audits, fact-checked Q&As, and automatic AI Web Builder implementation files.",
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
        desc: "End-to-end walkthrough for model-memory & HTML audits, Draft Templates, AI Web Builder JSON files, and 10-page Executive Brief PDFs."
      },
      brandSafety: {
        title: "4. Brand Safety Scanner & Hallucination Defense",
        desc: "Probing AI engines against verified ground truth to eliminate data voids, false claims, and competitor substitutions."
      },
      qaWorkspace: {
        title: "5. Fact-Checked Q&A Workspace",
        desc: "Intent-aware subpage crawling, 9-language RTL/LTR localization, absence-claim gating, FAQPage JSON-LD, and AI Web Builder Q&A exports."
      },
      webBuilder: {
        title: "6. Automatic AI Web Builder Implementation Files",
        desc: "Downloading No-Fault JSON handoff packages ready to send directly to Lovable, Cursor, Bolt, v0, Replit, or your web developer."
      },
      competitive: {
        title: "7. Competitive Track & Share of Voice",
        desc: "Methodology overview for citation comparisons across generative engines (advanced/upcoming module)."
      },
      reports: {
        title: "8. Executive PDF Reports, Code Exports & Audit History",
        desc: "10-page Executive Brief PDFs, Evidence JSON, /llms.txt, AI Web Builder JSON files, and audit history ledger."
      },
      accountSecurity: {
        title: "9. Account Security, MFA & Token Credits",
        desc: "5 starter tokens, +1 monthly accumulation, 0-token WAF protection, rate-limited password login, and mandatory TOTP 2FA/MFA."
      },
      faq: {
        title: "10. Frequently Asked Questions (FAQ)",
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
        desc: "Guía completa para auditorías multimodelo, plantillas borrador, archivos de implementación e informes PDF de 10 páginas."
      },
      brandSafety: {
        title: "4. Brand Safety Scanner y Defensa contra Alucinaciones",
        desc: "Pruebas de modelos de IA contra verdades verificadas para eliminar vacíos de datos y sustitución de competidores."
      },
      qaWorkspace: {
        title: "5. Espacio de Trabajo Q&A Verificado",
        desc: "Rastreo de subpáginas clave, localización en 9 idiomas RTL/LTR, control de afirmaciones y esquemas FAQPage."
      },
      webBuilder: {
        title: "6. Archivos Automáticos para AI Web Builders",
        desc: "Paquetes JSON No-Fault listos para enviar directamente a Lovable, Cursor, Bolt, v0, Replit o su desarrollador web."
      },
      competitive: {
        title: "7. Seguimiento Competitivo y Cuota de Voz",
        desc: "Monitoreo de probabilidades de citación frente a competidores en motores de respuesta generativa."
      },
      reports: {
        title: "8. Informes PDF Ejecutivos, Exportaciones e Historial",
        desc: "PDFs ejecutivos de 10 páginas, Evidence JSON, /llms.txt, archivos AI Web Builder e historial de auditorías."
      },
      accountSecurity: {
        title: "9. Seguridad de Cuenta, MFA y Créditos de Tokens",
        desc: "5 tokens iniciales, +1 mensual acumulado, protección WAF sin costo, inicio con contraseña y 2FA/MFA obligatorio."
      },
      faq: {
        title: "10. Preguntas Frecuentes (FAQ)",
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
        desc: "Guide complet pour l'audit multi-moteurs, les modèles brouillons, les fichiers Web Builder et les rapports PDF."
      },
      brandSafety: {
        title: "4. Brand Safety Scanner & Défense Anti-Hallucinations",
        desc: "Tester les IA contre les faits vérifiés pour éliminer les vides de données et substitutions de concurrents."
      },
      qaWorkspace: {
        title: "5. Espace de travail Q&A vérifié",
        desc: "Exploration des sous-pages clés, localisation 9 langues RTL/LTR, contrôle d'absence et schémas FAQPage."
      },
      webBuilder: {
        title: "6. Fichiers Automatiques pour AI Web Builders",
        desc: "Paquets JSON No-Fault prêts à envoyer directement à Lovable, Cursor, Bolt, v0, Replit ou votre développeur web."
      },
      competitive: {
        title: "7. Suivi Concurrentiel & Part de Voix",
        desc: "Surveiller les probabilités de citation et devancer les concurrents dans les réponses IA."
      },
      reports: {
        title: "8. Rapports PDF Exécutifs, Exports & Historique",
        desc: "PDF exécutifs de 10 pages, Evidence JSON, /llms.txt, fichiers AI Web Builder et registre d'audits."
      },
      accountSecurity: {
        title: "9. Sécurité du Compte, MFA & Crédits de Jetons",
        desc: "5 jetons de départ, +1 par mois, protection WAF 0 jeton, connexion par mot de passe et 2FA/MFA obligatoire."
      },
      faq: {
        title: "10. Foire Aux Questions (FAQ)",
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
        desc: "Multi-Modell-Audits, Draft-Vorlagen, AI-Web-Builder-Dateien und 10-seitige Executive PDF-Berichte."
      },
      brandSafety: {
        title: "4. Brand Safety Scanner & Halluzinationsabwehr",
        desc: "KI-Modelle gegen verifizierte Fakten prüfen und Datenlücken schließen."
      },
      qaWorkspace: {
        title: "5. Faktengeprüfter Q&A-Arbeitsbereich",
        desc: "Intent-basiertes Subpage-Crawling, 9 Sprachen (RTL/LTR), Abwesenheits-Schutz und FAQPage-Export."
      },
      webBuilder: {
        title: "6. Automatische AI-Web-Builder-Dateien",
        desc: "No-Fault JSON-Implementierungspakete zum direkten Versand an Lovable, Cursor, Bolt, v0, Replit oder Entwickler."
      },
      competitive: {
        title: "7. Wettbewerbs-Tracking & Share of Voice",
        desc: "Zitierwahrscheinlichkeiten im Vergleich zu Mitbewerbern überwachen."
      },
      reports: {
        title: "8. Executive PDF-Berichte, Exporte & Audit-Historie",
        desc: "10-seitige PDF-Berichte, Evidence JSON, /llms.txt, Web-Builder-JSON und Audit-Journal."
      },
      accountSecurity: {
        title: "9. Kontosicherheit, MFA & Token-Guthaben",
        desc: "5 Start-Tokens, +1 monatlich, 0-Token-WAF-Schutz, Passwort-Anmeldung und verpflichtendes TOTP 2FA/MFA."
      },
      faq: {
        title: "10. Häufig gestellte Fragen (FAQ)",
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
        desc: "Multi-model audits, Draft Templates, AI Web Builder bestanden en PDF rapportages van 10 pagina's."
      },
      brandSafety: {
        title: "4. Brand Safety Scanner & Hallucinatie Defensie",
        desc: "AI-modellen toetsen aan geverifieerde feiten om data voids te elimineren."
      },
      qaWorkspace: {
        title: "5. Fact-Checked Q&A Werkruimte",
        desc: "Subpagina-crawling, 9 talen RTL/LTR, beveiliging tegen ontbrekende claims en FAQPage schema's."
      },
      webBuilder: {
        title: "6. Automatische AI Web Builder Bestanden",
        desc: "No-Fault JSON-implementatiepakketten klaar voor Lovable, Cursor, Bolt, v0, Replit of uw webontwikkelaar."
      },
      competitive: {
        title: "7. Concurrentiemonitoring & Share of Voice",
        desc: "Citatiekansen vergelijken met branchegenoten in generatieve antwoorden."
      },
      reports: {
        title: "8. Executive PDF Rapporten, Exports & Geschiedenis",
        desc: "PDF-rapporten van 10 pagina's, Evidence JSON, /llms.txt, Web Builder JSON en auditregister."
      },
      accountSecurity: {
        title: "9. Accountbeveiliging, MFA & Token-tegoed",
        desc: "5 starttokens, +1 maandelijkse aanvulling, 0-token WAF-bescherming, wachtwoordlogin en verplichte TOTP 2FA/MFA."
      },
      faq: {
        title: "10. Veelgestelde Vragen (FAQ)",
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
        desc: "マルチモデル監査、ドラフトテンプレート、AI Webビルダー用JSON、および10ページPDFレポート。"
      },
      brandSafety: {
        title: "4. ブランドセーフティ＆ハルシネーション防御",
        desc: "検証済み事実とAI回答を照合し、データボイドや競合他社への置換を排除。"
      },
      qaWorkspace: {
        title: "5. ファクトチェック済みQ&Aワークスペース",
        desc: "主要サブページ巡回、9言語RTL/LTR対応、根拠検証、およびSchema.org FAQPage生成。"
      },
      webBuilder: {
        title: "6. AI Webビルダー向け自動実装ファイル",
        desc: "Lovable、Cursor、Bolt、v0、Replitや開発者へそのまま送信できるNo-Fault JSON実装パッケージ。"
      },
      competitive: {
        title: "7. 競合トラッキングとシェア・オブ・ボイス",
        desc: "AI検索回答における引用獲得確率を競合他社と比較・監視。"
      },
      reports: {
        title: "8. エグゼクティブPDFレポート、実装ファイル、監査履歴",
        desc: "10ページPDF、Evidence JSON、/llms.txt、AI Webビルダー用JSONおよび監査元帳。"
      },
      accountSecurity: {
        title: "9. アカウントセキュリティ、MFA、トークンクレジット",
        desc: "初回5トークン、毎月+1トークン付与、WAFブロック時0トークン消費、必須TOTP 2FA/MFA対応。"
      },
      faq: {
        title: "10. よくある質問 (FAQ)",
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
        desc: "多模型交叉评估、草案模板、AI 建站实施文件及 10 页高管级 PDF 报告。"
      },
      brandSafety: {
        title: "4. 品牌安全扫描仪与 AI 幻觉防御",
        desc: "对比权威基准事实，消除 AI 数据真空与竞品替代风险。"
      },
      qaWorkspace: {
        title: "5. 事实校验问答空间 (Q&A Workspace)",
        desc: "意图子页面抓取、9 国语言 RTL/LTR 本地化、事实门槛保护及 Schema.org FAQPage 生成。"
      },
      webBuilder: {
        title: "6. AI 建站工具自动实施文件",
        desc: "下载可直接发送给 Lovable、Cursor、Bolt、v0、Replit 或网页开发者的 No-Fault JSON 实施包。"
      },
      competitive: {
        title: "7. 竞争追踪与 AI 声音份额 (Share of Voice)",
        desc: "监控高意图搜索词下与竞品的 AI 引用率对比与替代策略。"
      },
      reports: {
        title: "8. 高管级 PDF 报告、代码导出与历史台账",
        desc: "10 页 PDF 简报、Evidence JSON、/llms.txt、AI 建站 JSON 文件及审计历史记录。"
      },
      accountSecurity: {
        title: "9. 账户安全、MFA 多因素认证与积分制度",
        desc: "注册赠送 5 个初始积分、每月自动累积 +1 积分、WAF 拦截免扣积分、强制 TOTP 2FA/MFA。"
      },
      faq: {
        title: "10. 常见问题解答 (FAQ)",
        desc: "关于评分标准、结构化数据落地与最佳实践的技术解答。"
      }
    }
  },
  hebrew: {
    dir: 'rtl',
    title: "מרכז תמיכה ותיעוד",
    subtitle: "למדו את אומנות האופטימיזציה למנועי בינה מלאכותית (GEO). מדריכים מקיפים, ארכיטקטורה טכנולוגית וקובצי הטמעה מוכנים לבונה האתרים.",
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
        desc: "ביקורת רב-מנועית וניתוח DOM, תבניות טיוטה לנתונים פנימיים, קבצים לבונה אתרים ודוח PDF בן 10 עמודים."
      },
      brandSafety: {
        title: "4. סורק בטיחות מותג והגנה מפני הזיות AI",
        desc: "בדיקת מודלים אל מול עובדות מאומתות לחיסול חללי מידע והחלפות מתחרים."
      },
      qaWorkspace: {
        title: "5. סביבת עבודה לשאלות ותשובות מאומתות עובדתית",
        desc: "סריקת דפי משנה (/pricing, /faq, /docs), תמיכה ב-9 שפות RTL/LTR, סינון טענות שגויות והפקת FAQPage Schema."
      },
      webBuilder: {
        title: "6. קובצי הטמעה אוטומטיים לבוני אתרים מבוססי AI",
        desc: "הורדת חבילות No-Fault JSON מוכנות לשליחה ישירה אל Lovable, Cursor, Bolt, v0, Replit או למפתח האתר שלכם."
      },
      competitive: {
        title: "7. מעקב תחרותי ונתח קול ב-AI",
        desc: "ניטור הסתברויות ציטוט ודחיקת מתחרים בתוצאות חיפוש מבוססות AI."
      },
      reports: {
        title: "8. דוחות PDF מנהליים, קובצי ייצוא והיסטוריית פעילות",
        desc: "דוחות PDF בני 10 עמודים, Evidence JSON, קובץ /llms.txt, קובצי AI Web Builder והיסטוריית ביקורות."
      },
      accountSecurity: {
        title: "9. אבטחת חשבון, אימות דו-שלבי (MFA) וקרדיטים",
        desc: "5 טוקנים להתחלה, +1 צבירה חודשית, הגנת WAF ללא חיוב טוקנים ואימות דו-שלבי TOTP 2FA/MFA חובה."
      },
      faq: {
        title: "10. שאלות נפוצות (FAQ)",
        desc: "תשובות מעשיות לגבי ציונים, סכמות, קובצי הטמעה ושיטות עבודה."
      }
    }
  },
  arabic: {
    dir: 'rtl',
    title: "مركز الدعم والتوثيق",
    subtitle: "أتقن فن تحسين محركات البحث التوليدية (GEO). أدلة شاملة وملفات تنفيذ تلقائية جاهزة للإرسال مباشرة إلى منشئ المواقع الخاص بك.",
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
        desc: "تدقيق متعدد النماذج وتحليل HTML، قوالب مسودة، ملفات منشئ المواقع، وتقارير PDF من 10 صفحات."
      },
      brandSafety: {
        title: "4. ماسح أمان العلامة التجارية والدفاع ضد الهلوسة",
        desc: "فحص نماذج الذكاء الاصطناعي ضد الحقائق المعتمدة للقضاء على فجوات البيانات."
      },
      qaWorkspace: {
        title: "5. مساحة عمل الأسئلة والأجوبة المحققة",
        desc: "زحف الصفحات الفرعية، الدعم بـ 9 لغات RTL/LTR، تصفية الادعاءات غير المؤكدة، وتوليد مخططات FAQPage."
      },
      webBuilder: {
        title: "6. ملفات التنفيذ التلقائية لمنشئي المواقع بالذكاء الاصطناعي",
        desc: "حزم No-Fault JSON جاهزة للإرسال مباشرة إلى Lovable أو Cursor أو Bolt أو v0 أو Replit أو مطور الويب."
      },
      competitive: {
        title: "7. التتبع التنافسي وحصة الصوت",
        desc: "مراقبة احتمالات الاقتباس واستبدال المنافسين في إجابات الذكاء الاصطناعي."
      },
      reports: {
        title: "8. تقارير PDF التنفيذية وملفات التصدير وسجل التدقيق",
        desc: "تقارير PDF من 10 صفحات، وملفات Evidence JSON و/llms.txt وحزم منشئ المواقع وسجل العمليات."
      },
      accountSecurity: {
        title: "9. أمان الحساب، المصادقة الثنائية (MFA) ورصيد الرموز",
        desc: "5 رموز بداية، +1 رمز شهري متراكم، حماية WAF بدون خصم رموز، ومصادقة TOTP 2FA/MFA إلزامية."
      },
      faq: {
        title: "10. الأسئلة الشائعة (FAQ)",
        desc: "إجابات عملية حول الدرجات والمخططات الهيكلية وملفات التنفيذ."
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
    a: "Enomai AIO runs model-memory probes against configured AI endpoints (Google Gemini, OpenAI, and Anthropic Claude) alongside static HTML & schema signal analysis. Engine telemetry reports which model APIs succeeded for each run so unavailable engines never skew or pad your GEO Visibility Score (0–100)."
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
    q: "How do Automatic AI Web Builder Implementation Files work?",
    a: "Whenever you run a GEO Journey audit or generate a Q&A batch, Enomai automatically prepares structured No-Fault JSON implementation files (*_ai_web_builder_*.json for GEO Journey action items and *_ai_web_builder_qa_*.json for the Q&A Export Hub). Each file packages a ready-to-paste agent prompt, syntax-checked HTML and Schema.org JSON-LD, existing <head> schema merge rules, RTL/LTR language tags, an excluded_items_audit list of unverified items, and an if_in_doubt_user_confirmation_protocol so you can upload or send the file straight to Lovable, Cursor, Bolt, v0, Replit, Windsurf, or your web developer."
  },
  {
    category: "Technical Implementation",
    q: "Why do some Information Gain code fixes include [ADD YOUR ...] Draft Template placeholders?",
    a: "To guarantee zero fabricated statistics, Enomai marks proprietary KPI and benchmark additions in Information Gain recommendations as explicit Draft Templates with [ADD YOUR ...] placeholders and draft badges. When you hand the AI Web Builder file to an agent or developer, it instructs them to pause and confirm your real internal metrics before publishing."
  },
  {
    category: "Technical Implementation",
    q: "How do I embed the generated Schema.org JSON-LD code?",
    a: "Copy the JSON-LD script block generated by the GEO Journey, Brand Safety Scanner, or Q&A Workspace (or download the Ready for AI Web Builder JSON package), and merge it inside the <head>...</head> of the matching page template alongside matching visible FAQ HTML. Validate the deployment using Google's public Rich Results Test Tool (search.google.com/test/rich-results)."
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
    q: "How often should I run audits, and what is included in the PDF reports and exports?",
    a: "We recommend running GEO Journey audits weekly and immediately after major site releases or PR campaigns. Enomai produces a 10-page Executive Brief PDF (with optional Technical Playbook), score formula breakdowns, SHA provenance hashes, transparent 'Not Tested' disclosures for unavailable models, and UTF-8 Unicode support—plus downloadable AI Answer Readiness PDFs, Evidence JSON (*_evidence_trail.json), /llms.txt, and Automatic AI Web Builder JSON implementation packages."
  },
  {
    category: "Account & Tokens",
    q: "How does the Token System and monthly accumulation operate?",
    a: "New accounts receive 5 complimentary starter tokens upon registration. Non-premium accounts also receive +1 additional token on the 1st of each calendar month (accumulating automatically even while offline). Running a GEO Journey audit or a Q&A Workspace generation consumes 1 token, while Competitive Monitoring consumes 1 token per brand evaluated (1 + number of competitors). With 0-Token WAF Protection, blocked or insufficient-DOM crawls never deduct a token. During the initial deploy phase, paid checkout is paused and all users start with 5 free tokens."
  },
  {
    category: "Account & Tokens",
    q: "How does Account Security and Two-Factor Authentication (MFA) work?",
    a: "Sign in with your verified email or username and password protected by rate-limited authentication and signed MFA challenge tokens. To protect brand audit ledgers, TOTP Two-Factor Authentication (compatible with Google Authenticator and Microsoft Authenticator via scannable QR code) is optional during your first 24 hours and mandatory thereafter."
  },
  {
    category: "Technical Implementation",
    q: "What happens if a website blocks crawlers with a WAF or bot wall?",
    a: "If a target domain blocks direct static HTML crawling, Enomai AIO first attempts recovery via Google PageSpeed Insights (PSI) fallback. If the site remains strictly blocked or returns insufficient public DOM, the platform refuses to fabricate synthetic scores and charges 0 tokens."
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
                { id: 'section-web-builder', label: t.sections.webBuilder.title, icon: FileCode },
                { id: 'section-competitive', label: t.sections.competitive.title, icon: Layers },
                { id: 'section-reports', label: t.sections.reports.title, icon: FileText },
                { id: 'section-account', label: t.sections.accountSecurity.title, icon: ShieldCheck },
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
                The GEO Journey is the flagship analysis engine. It inspects static HTML &amp; schema signals (including H1 counts and existing JSON-LD blocks), runs model-memory AI probes, checks Wikidata knowledge graph grounding, and prepares downloadable AI Web Builder implementation files, draft code &amp; schema remedies, and 10-page Executive Brief PDFs.
              </p>
            </div>

            {/* Workflow steps */}
            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md">1</div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Live Pre-Flight Inspection, Brand Color Mirroring &amp; PSI Fallback</h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Enter any website URL (e.g. <code>stripe.com</code> or <code>mycompany.com</code>). Enomai extracts the brand logo and primary palette to dynamically mirror your brand theme across the workspace, and uses Google PageSpeed Insights (PSI) fallback if static HTML is thin. If a WAF blocks all crawling, 0 tokens are charged.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md">2</div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Multi-Model Cross-Validation (Gemini, OpenAI, Claude) &amp; DOM Signal Benchmark</h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Runs model-memory API probes across Google Gemini, OpenAI, and Anthropic Claude alongside a deterministic Signal Benchmark of live HTML &amp; schema signals. If any external model API fails or hits quota, Enomai reports <code>Engine unavailable this run</code> and excludes it cleanly from weighted averages.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md">3</div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Entity Knowledge Graph &amp; AI Grounding Verification</h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Audits your Schema.org taxonomy, corporate registration/tax IDs, Wikidata QID associations, and declared topics to ensure AI engines do not conflate your brand with generic terms.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md">4</div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Generate Code &amp; Schema Fixes, Draft Templates &amp; Ready for AI Web Builder Files</h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Click <strong>Generate Code &amp; Schema Fix</strong> on any priority action item to inspect H1-count-aware HTML remedies, Schema.org JSON-LD blocks, or honest <strong>Draft Templates</strong> (marking first-party Information Gain metrics with explicit <code>[ADD YOUR ...]</code> fields). Then click <strong>Ready for AI Web Builder</strong> to download a complete No-Fault JSON implementation file, alongside Evidence JSON and <code>/llms.txt</code>.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5">
                <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md">5</div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Download 10-Page Executive Brief PDF &amp; Technical Playbook</h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Click <strong>Download Executive Brief (PDF)</strong> to render a comprehensive 10-page deliverable (or the Technical Playbook) featuring weighted score math, provenance hashes, transparent &quot;Not Tested&quot; disclosures for skipped engines, radar graphics, and UTF-8 Unicode support.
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
                  <Globe className="w-4 h-4 text-primary" /> 9-Language RTL/LTR Localization &amp; Intent Subpage Crawling
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Automatically discovers and crawls high-intent subpages (<code>/pricing</code>, <code>/plans</code>, <code>/faq</code>, <code>/docs</code>, <code>/about</code>) and generates grounded Q&amp;A pairs across English, Spanish, French, German, Dutch, Japanese, Mandarin, Hebrew (<code>dir=&quot;rtl&quot;</code>), and Arabic (<code>dir=&quot;rtl&quot;</code>) — up to <strong>30 pairs on standard accounts</strong> and up to <strong>50 pairs on Premium</strong>.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" /> Absence-Claim Gating &amp; AI Web Builder Export Hub
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Every Q&amp;A is verified against retrieved passages and protected by strict absence-claim gating: items flagged as <code>not_found_in_crawl</code> or claiming a site &quot;does not publish&quot; details never enter publish-ready <code>FAQPage</code> JSON-LD. Export verified sets directly through the <strong>AI Web Builder Export Hub</strong> (all verified languages, single language, or single Q&amp;A item), <code>.json</code>, <code>.txt</code>, or PDF.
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
          {/* SECTION 6: AUTOMATIC AI WEB BUILDER IMPLEMENTATION FILES */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-web-builder" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <FileCode className="w-3.5 h-3.5" />
                Zero-Translation Site Deployment
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.webBuilder.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.sections.webBuilder.desc} Every exported JSON file enforces Enomai&apos;s No-Fault verification gate so coding agents and developers only apply syntax-checked, domain-grounded changes.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-primary" /> GEO Journey Package (<code>*_ai_web_builder_*.json</code>)
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Generated from any measured action item after clicking <strong>Generate Code &amp; Schema Fix</strong> → <strong>Ready for AI Web Builder</strong> (<code>ENOMAI_NO_FAULT_AI_WEB_BUILDER_TASK</code>). Packs <code>quick_paste_agent_prompt</code>, <code>verified_ground_truth_facts</code>, <code>live_dom_preconditions</code> (SPA detection, H1 counts, existing schemas), <code>remediation_execution_plan</code>, and <code>post_implementation_verification_checklist</code>.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <BrainCircuit className="w-4 h-4 text-emerald-500" /> Q&amp;A Export Hub Package (<code>*_ai_web_builder_qa_*.json</code>)
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Export all verified languages, a single language, or a single Q&amp;A item (<code>ENOMAI_NO_FAULT_QA_AI_WEB_BUILDER_TASK</code>). Groups pairs by language with matching <code>visible_faq_html</code> (accessible accordion or semantic article), <code>lang</code> &amp; <code>dir=&quot;rtl|ltr&quot;</code> attributes, <code>faq_json_ld_script_tag</code>, <code>llms_txt_faq_section</code>, and <code>excluded_items_audit</code>.
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white">Non-Destructive Schema Merge</h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Instructs your builder to merge new Question items into existing <code>mainEntity</code> arrays instead of creating duplicate <code>FAQPage</code> blocks.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white">Visible-Content Parity</h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Requires matching visible FAQ HTML wherever <code>FAQPage</code> JSON-LD is embedded to satisfy Google Rich Results parity rules.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white">&quot;If-in-Doubt&quot; Confirmation Protocol</h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Prompts the agent to pause and ask you before replacing <code>[ADD YOUR ...]</code> Draft Template metrics or guessing target routes.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white">Excluded-Items Audit</h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Explicitly lists any <code>not_found_in_crawl</code>, absence-claim, or flagged items inside <code>excluded_items_audit</code> so agents never publish them.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong className="text-slate-900 dark:text-white block mb-1">3-Step Handoff Workflow:</strong>
              1. Download the <code>*_ai_web_builder_*.json</code> file from GEO Journey or the Q&amp;A Export Hub. → 2. Upload or paste it (or copy its <code>quick_paste_agent_prompt</code>) into Lovable, Cursor, Bolt, v0, Replit, Windsurf, or email it to your developer. → 3. Answer any confirmation questions from <code>if_in_doubt_user_confirmation_protocol</code> and validate live markup with Google Rich Results Test.
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 7: COMPETITIVE TRACK & SHARE OF VOICE */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-competitive" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <Layers className="w-3.5 h-3.5" />
                Benchmark Methodology (Advanced / Upcoming Module)
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.competitive.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                This module (currently omitted from the default sidebar navigation as billing tiers roll out) evaluates your brand&apos;s citation frequency and sentiment side-by-side with competitors across configured AI engines.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">Citation Share of Voice</h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Reveals how often AI answers name your brand versus competitors when buyers ask category-level comparison prompts.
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
          {/* SECTION 8: EXECUTIVE PDF REPORTS, CODE EXPORTS & AUDIT HISTORY */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-reports" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <FileText className="w-3.5 h-3.5" />
                Client-Ready &amp; Builder-Ready Deliverables
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.reports.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Every audit conducted on Enomai AIO can be exported as an executive PDF report or a structured implementation file. All PDFs feature pixel-perfect A4 pagination, dual logos, timestamped filenames, transparent &quot;Not Tested&quot; disclosures, and complete UTF-8 Unicode support.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <div className="flex items-center gap-2 text-primary font-bold">
                  <Download className="w-4 h-4" />
                  <span>GEO Journey 10-Page Executive Brief PDF</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  10-page executive audit (plus Technical Playbook option) covering 5 core traits, 10 Google parameters, weighted score math, provenance hashes, &quot;Not Tested&quot; disclosures, Knowledge Graph grounding, and deployable code fixes.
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
                  Multi-page security audit containing ground truth baselines, multi-model probe evaluations, hallucination risk assessments, and /llms.txt remediation roadmap.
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
                  English-standardized CMO/Brand/Legal audit with dual Enomai + Brand logos, 9-language RTL/LTR coverage, source-grounded Q&amp;A verification status, absence-claim filtering, and gated <code>FAQPage</code> JSON-LD.
                </p>
                <div className="font-mono text-[10px] text-slate-500 pt-1">
                  <code>Enomai_AI_Answer_Readiness_[domain].pdf</code>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <div className="flex items-center gap-2 text-emerald-600 font-bold">
                  <FileCode className="w-4 h-4" />
                  <span>AI Web Builder JSON, Evidence JSON &amp; /llms.txt</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Machine-readable No-Fault JSON handoff packages ready to send directly to Lovable, Cursor, Bolt, v0, Replit, or your web developer, alongside raw Evidence JSON trails and root <code>/llms.txt</code> files.
                </p>
                <div className="font-mono text-[10px] text-slate-500 pt-1 space-y-0.5">
                  <div><code>[domain]_ai_web_builder_[item].json</code></div>
                  <div><code>[domain]_ai_web_builder_qa_[scope].json</code></div>
                  <div><code>[domain]_evidence_trail.json</code> / <code>[domain]-llms.txt</code></div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3">
                <History className="w-5 h-5 text-primary shrink-0" />
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white">Audit History Ledger</h4>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                    Every audit is saved in your account ledger. Review past radar charts and download PDFs or implementation exports anytime from the <strong>History</strong> tab.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 9: ACCOUNT SECURITY, MFA & TOKEN CREDITS */}
          {/* --------------------------------------------------------------------- */}
          <section id="section-account" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 scroll-mt-6 border border-slate-200 dark:border-white/10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-widest">
                <ShieldCheck className="w-3.5 h-3.5" />
                Security &amp; Credit Governance
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {t.sections.accountSecurity.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.sections.accountSecurity.desc}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <Zap className="w-4 h-4 text-primary" /> 5 Starter Credits &amp; +1 Monthly Accumulation
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Every new account starts with <strong>5 free tokens</strong>, plus <strong>+1 token automatically added on the 1st of each month</strong>. GEO Journey audits and Q&amp;A generations cost 1 token each, and exporting PDFs, Evidence JSON, <code>/llms.txt</code>, and AI Web Builder files is included.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" /> 0-Token WAF Protection
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  If a target domain blocks crawlers via a Web Application Firewall (WAF) and cannot be recovered via Google PSI fallback, Enomai refuses to fabricate synthetic scores and charges <strong>0 tokens</strong>.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-500" /> Hardened Auth, Signed MFA Challenges &amp; TOTP 2FA
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Sign in with your username/email and password protected by rate-limited login and password-reset endpoints plus signed MFA challenge tokens. TOTP Two-Factor Authentication (via Google or Microsoft Authenticator QR code) is optional during your first 24 hours and mandatory thereafter.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <Eye className="w-4 h-4 text-cyan-500" /> Dynamic Brand Theme &amp; Light/Dark/Auto Modes
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Switch between Light, Dark, and System Auto themes from the sidebar. During brand audits, the workspace dynamically mirrors the audited company&apos;s brand palette and resets cleanly when you navigate to another page.
                </p>
              </div>
            </div>
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* SECTION 10: EXPANDED & CATEGORIZED FAQS */}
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
                { id: 'Brand Safety & Hallucinations', label: 'Brand Safety & Hallucinations' },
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
