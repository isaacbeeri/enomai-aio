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
  MessageSquare
} from 'lucide-react';

const TRANSLATIONS = {
  english: {
    dir: 'ltr',
    title: "Help & Documentation Center",
    subtitle: "Master the art of Generative Engine Optimization (GEO) and optimize your brand's presence in AI search engines.",
    searchPlaceholder: "Search documentation, features, or FAQs...",
    languageLabel: "Page Language",
    tocTitle: "Table of Contents",
    sections: {
      platform: {
        title: "1. About Enomai AIO Platform",
        content: "Enomai AIO is a state-of-the-art Generative Engine Optimization (GEO) platform. Just as traditional SEO optimized your website for keyword indexers like Google, Enomai AIO optimizes your brand's visibility, mention rate, and citation density across AI-powered search engines, including Gemini, ChatGPT, Copilot, and Grok. We analyze how AI engines crawl, summarize, and cite your domain, providing real-time technical and content scorecards."
      },
      marketingValue: {
        title: "2. Value Derived for Marketing Teams",
        content: "AI search engines answer user queries directly, reducing traditional search click-through rates. By using Enomai AIO, marketing teams can: secure brand citations in high-authority AI summary answers, protect brand equity from competitive hallucination, keep a constant watch on competitive visibility share, and generate fact-checked schema markups that AI engines prioritize."
      },
      features: {
        title: "3. Main Features & Usage Guide",
        items: [
          {
            title: "GEO Journey Audit",
            icon: Compass,
            desc: "Conducts multi-engine audits to check technical accessibility, content snippability, topical authority, and semantic relevance.",
            example: "Example: Submit your homepage URL (e.g. stripe.com). The system simulates crawls and returns an aggregated GEO score card (0-100), highlighted action plans, and cross-checks from Gemini, OpenAI, and Claude."
          },
          {
            title: "Q&A Workspace",
            icon: BrainCircuit,
            desc: "Generates semantic Q&A pairs specifically written and fact-checked to satisfy AI engine search retrieval models.",
            example: "Example: Supply your product URL and specify focus areas. The AI generates target questions and cited answers. You can export these as structured JSON FAQ schemas or txt documents."
          },
          {
            title: "Competitive Track",
            icon: Layers,
            desc: "Allows you to monitor your brand's citation probability percentages side-by-side with industry competitors on key search terms.",
            example: "Example: Create a campaign comparing 'stripe.com' against 'paypal.com' and 'adyen.com' for the query 'best online payments platform'."
          },
          {
            title: "Developer API",
            icon: KeyRound,
            desc: "Integrate Enomai AIO's engine simulation and metric scores directly into your marketing CI/CD pipelines.",
            example: "Example: Query the /api/journey/run endpoint with a curl post request to automate website health checks."
          }
        ]
      },
      faq: {
        title: "4. Frequently Asked Questions (FAQ)",
        items: [
          {
            q: "What is Generative Engine Optimization (GEO)?",
            a: "GEO is the practice of optimizing content to be easily retrieved, summarized, and cited by Large Language Models (LLMs) and search assistants."
          },
          {
            q: "How does the Consensus Scorer work?",
            a: "It aggregates evaluations from multiple model endpoints (Gemini, GPT-4o-mini, and Claude) to average out endpoint-specific bias."
          },
          {
            q: "How do I embed the generated schemas?",
            a: "Copy the FAQ JSON-LD markup and paste it inside the <head> block of the respective page on your site."
          },
          {
            q: "Why do my scores differ across different AI engines (Gemini vs. ChatGPT)?",
            a: "Google Gemini relies heavily on structured schema data, entity links, and high-authority page indexing, whereas OpenAI's ChatGPT weights real-time web-scraping consensus and user-generated citations (like Reddit, forums, or Trustpilot reviews) more heavily."
          },
          {
            q: "What is a 'Good' GEO visibility score?",
            a: "A score between 0-50 indicates high citation vulnerability, 50-70 is a moderate benchmark, 70-85 represents a strong optimized presence, and 85+ is the market-leading threshold where a brand is consistently referenced as a primary recommendation."
          },
          {
            q: "How often should I run a GEO Journey Audit?",
            a: "We recommend running audits weekly or immediately following major content updates/PR campaigns to verify that the AI models' crawl states and citation weights have adjusted to the changes."
          },
          {
            q: "How does the Token System and Admin access work?",
            a: "Standard registered accounts receive 5 tokens with monthly automated resets. Super Admin accounts (isaac.beeri@gmail.com) receive unlimited tokens (999,999) and access to the /admin Portal."
          },
          {
            q: "What is the Live System Debugger widget?",
            a: "The floating '🐛 Live Debug Window' at the bottom-right corner of your screen provides real-time diagnostics for your session email, admin role status, token balance, and HTTP API call events."
          },
          {
            q: "Does Enomai support multi-lingual optimization?",
            a: "Yes, the platform fully scrapes, generates, and validates Q&As and Schema structures across all 9 supported languages to secure international citation footprints."
          }
        ]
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
        title: "1. Sobre la plataforma Enomai AIO",
        content: "Enomai AIO es una plataforma avanzada de Optimización de Motores Generativos (GEO). Al igual que el SEO tradicional optimiza su sitio para indexadores de palabras clave como Google, Enomai AIO optimiza la visibilidad de su marca, la tasa de menciones y la densidad de citas en los motores de búsqueda impulsados por IA, como Gemini, ChatGPT, Copilot y Grok."
      },
      marketingValue: {
        title: "2. Valor para los Equipos de Marketing",
        content: "Los motores de búsqueda de IA responden directamente a las consultas, reduciendo las tasas de clics tradicionales. Al usar Enomai AIO, los equipos de marketing pueden: asegurar citas de marca en resúmenes de IA, proteger el valor de marca contra alucinaciones competitivas, y generar marcado de esquemas que los motores priorizan."
      },
      features: {
        title: "3. Funciones Principales y Guía de Uso",
        items: [
          {
            title: "Auditoría GEO Journey",
            icon: Compass,
            desc: "Realiza auditorías de múltiples motores para verificar la accesibilidad técnica, la facilidad de fragmentación, la autoridad temática y la relevancia semántica.",
            example: "Ejemplo: Envíe la URL de su página de inicio (ej. stripe.com). El sistema simula rastreos y devuelve una puntuación GEO agregada (0-100) y planes de acción."
          },
          {
            title: "Espacio de Trabajo Q&A",
            icon: BrainCircuit,
            desc: "Genera pares de preguntas y respuestas semánticas escritas y verificadas para satisfacer los modelos de recuperación de IA.",
            example: "Ejemplo: Ingrese la URL de su producto. La IA genera preguntas y respuestas citadas que puede exportar como esquemas FAQ JSON-LD o archivos TXT."
          },
          {
            title: "Seguimiento Competitivo",
            icon: Layers,
            desc: "Le permite monitorear el porcentaje de probabilidad de citas de su marca lado a lado con sus competidores.",
            example: "Ejemplo: Cree una campaña comparando 'stripe.com' con 'paypal.com' para la consulta 'mejor plataforma de pagos'."
          },
          {
            title: "API de Desarrollador",
            icon: KeyRound,
            desc: "Integre las puntuaciones de Enomai AIO directamente en sus pipelines de marketing.",
            example: "Ejemplo: Consulte el endpoint /api/journey/run mediante una solicitud curl POST para automatizar las auditorías."
          }
        ]
      },
      faq: {
        title: "4. Preguntas Frecuentes (FAQ)",
        items: [
          {
            q: "¿Qué es la Optimización de Motores Generativos (GEO)?",
            a: "GEO es la práctica de optimizar el contenido para que los modelos de lenguaje (LLM) lo recuperen, resuman y citen fácilmente."
          },
          {
            q: "¿Cómo funciona el Consensus Scorer?",
            a: "Agrupa evaluaciones de múltiples modelos (Gemini, GPT, Claude) para eliminar el sesgo de un solo proveedor."
          },
          {
            q: "¿Cómo inserto los esquemas generados?",
            a: "Copie el código FAQ JSON-LD generado y péguelo dentro del bloque <head> de la página respectiva en su sitio."
          },
          {
            q: "¿Por qué difieren mis puntuaciones entre diferentes motores de IA (Gemini vs. ChatGPT)?",
            a: "Google Gemini se basa en gran medida en datos de esquemas estructurados, enlaces de entidades e indexación de páginas de alta autoridad, mientras que ChatGPT de OpenAI pondera más el consenso de raspado web en tiempo real y las citas generadas por los usuarios (como Reddit, foros o reseñas de Trustpilot)."
          },
          {
            q: "¿Qué es una 'Buena' puntuación de visibilidad GEO?",
            a: "Una puntuación entre 0-50 indica alta vulnerabilidad de citas, 50-70 es un punto de referencia moderado, 70-85 representa una presencia optimizada sólida y 85+ es el umbral líder del mercado donde una marca se referencia constantemente como recomendación principal."
          },
          {
            q: "¿Con qué frecuencia debo realizar una auditoría GEO Journey?",
            a: "Recomendamos realizar auditorías semanalmente o inmediatamente después de actualizaciones de contenido importantes o campañas de relaciones públicas para verificar que los estados de rastreo de los modelos de IA y los pesos de las citas se hayan adaptado a los cambios."
          },
          {
            q: "¿Admite Enomai la optimización multilingüe?",
            a: "Sí, la plataforma rastrea, genera y valida por completo estructuras de preguntas y respuestas y esquemas en los 9 idiomas admitidos para asegurar la presencia de citas internacionales."
          }
        ]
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
        title: "1. À propos de la plateforme Enomai AIO",
        content: "Enomai AIO est une plateforme de pointe pour l'optimisation pour moteurs génératifs (GEO). Tout comme le SEO traditionnel optimise votre site pour des indexeurs comme Google, Enomai AIO optimise la visibilité, le taux de mention et la densité de citation de votre marque sur les moteurs IA (Gemini, ChatGPT, Copilot, Grok)."
      },
      marketingValue: {
        title: "2. Valeur pour les Équipes Marketing",
        content: "Les moteurs IA répondent directement aux requêtes, réduisant les clics traditionnels. Avec Enomai AIO, les équipes marketing sécurisent les citations dans les synthèses IA, protègent leur réputation et génèrent des balises de schéma prioritaires."
      },
      features: {
        title: "3. Fonctionnalités Principales & Guide d'Utilisation",
        items: [
          {
            title: "GEO Journey Audit",
            icon: Compass,
            desc: "Effectue des audits multi-modèles pour vérifier l'accessibilité technique, la pertinence sémantique et l'autorité thématique.",
            example: "Exemple : Soumettez l'URL de votre site (ex: stripe.com) pour obtenir un score GEO global (0-100) et des recommandations."
          },
          {
            title: "Espace de travail Q&A",
            icon: BrainCircuit,
            desc: "Génère des paires Q&A sémantiques rédigées et vérifiées pour optimiser les réponses des moteurs IA.",
            example: "Exemple : Saisissez l'URL de votre produit. L'IA génère des questions cibles et réponses citées exportables en FAQ JSON-LD."
          },
          {
            title: "Suivi Concurrentiel",
            icon: Layers,
            desc: "Comparez la probabilité de citation de votre marque à celle de vos concurrents sur des mots-clés clés.",
            example: "Exemple : Créez une campagne comparant 'stripe.com' à 'paypal.com' pour la requête 'meilleure plateforme de paiement'."
          },
          {
            title: "API Développeur",
            icon: KeyRound,
            desc: "Intégrez les scores de simulation d'Enomai AIO directement dans vos pipelines de marketing digital.",
            example: "Exemple : Interrogez le point d'accès /api/journey/run via une requête POST curl."
          }
        ]
      },
      faq: {
        title: "4. Foire Aux Questions (FAQ)",
        items: [
          {
            q: "Qu'est-ce que l'optimisation pour moteurs génératifs (GEO) ?",
            a: "La GEO consiste à optimiser le contenu pour qu'il soit facilement extrait, résumé et cité par les grands modèles de langage (LLM)."
          },
          {
            q: "Comment fonctionne le Consensus Scorer ?",
            a: "Il combine les évaluations de Gemini, GPT et Claude pour éliminer les biais d'un seul modèle."
          },
          {
            q: "Comment intégrer les schémas FAQ générés ?",
            a: "Copiez le code JSON-LD et collez-le dans la balise <head> de la page correspondante de votre site."
          },
          {
            q: "Pourquoi mes scores diffèrent-ils selon les moteurs d'IA (Gemini vs. ChatGPT) ?",
            a: "Google Gemini s'appuie fortement sur les données de schéma structurées, les liens d'entités et l'indexation des pages à haute autorité, tandis que ChatGPT d'OpenAI privilégie le consensus du web-scraping en temps réel et les citations d'utilisateurs (comme Reddit, les forums ou les avis Trustpilot)."
          },
          {
            q: "Qu'est-ce qu'un 'Bon' score de visibilité GEO ?",
            a: "Un score de 0 à 50 indique une forte vulnérabilité des citations, 50 à 70 est un indicateur modéré, 70 à 85 représente une solide présence optimisée, et 85+ est le seuil de leader du marché où une marque est systématiquement citée comme recommandation principale."
          },
          {
            q: "À quelle fréquence dois-je lancer un audit GEO Journey ?",
            a: "Nous recommandons de lancer des audits chaque semaine ou immédiatement après des mises à jour majeures du contenu ou des campagnes de relations publiques, afin de vérifier que l'indexation des modèles d'IA et le poids des citations se sont adaptés."
          },
          {
            q: "Enomai prend-il en charge l'optimisation multilingue ?",
            a: "Oui, la plateforme extrait, génère et valide entièrement les paires Q&A et les structures de schéma dans les 9 langues prises en charge pour garantir votre visibilité internationale."
          }
        ]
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
        title: "1. Über die Enomai AIO Plattform",
        content: "Enomai AIO ist eine hochmoderne GEO-Plattform (Generative Engine Optimization). Genauso wie klassisches SEO Ihre Website für Keyword-Suchmaschinen wie Google optimiert, optimiert Enomai AIO die Sichtbarkeit und Zitierrate Ihrer Marke in KI-Suchmaschinen wie Gemini, ChatGPT, Copilot und Grok."
      },
      marketingValue: {
        title: "2. Nutzen für Marketingteams",
        content: "KI-Suchmaschinen beantworten Fragen direkt, was die Klickraten klassischer Suchen senkt. Mit Enomai AIO können Marketingteams Markenzitate in KI-Zusammenfassungen sichern, den Markenwert schützen und strukturierte Daten erzeugen."
      },
      features: {
        title: "3. Hauptfunktionen & Nutzungsleitfaden",
        items: [
          {
            title: "GEO Journey Audit",
            icon: Compass,
            desc: "Führt Audits durch, um Barrierefreiheit, Snippability, thematische Autorität und semantische Relevanz zu bewerten.",
            example: "Beispiel: Geben Sie Ihre Homepage-URL ein (z. B. stripe.com). Das System simuliert Crawls und liefert einen GEO-Score (0-100)."
          },
          {
            title: "Q&A Arbeitsbereich",
            icon: BrainCircuit,
            desc: "Erstellt semantische Q&A-Paare, die KI-Suchmodelle optimal ansprechen.",
            example: "Beispiel: Produkt-URL eingeben. Die KI generiert Fragen und Antworten, die als JSON-LD FAQ exportiert werden können."
          },
          {
            title: "Wettbewerber-Tracking",
            icon: Layers,
            desc: "Vergleichen Sie die Wahrscheinlichkeit von Markenzitaten direkt mit Ihren Mitbewerbern.",
            example: "Beispiel: Kampagne erstellen, die 'stripe.com' mit 'paypal.com' für die Anfrage 'Beste Zahlungsplattform' vergleicht."
          },
          {
            title: "Entwickler-API",
            icon: KeyRound,
            desc: "Integrieren Sie die GEO-Bewertungen direkt in Ihre Marketing-Pipelines.",
            example: "Beispiel: Senden Sie eine curl POST-Anfrage an /api/journey/run zur automatisierten Prüfung."
          }
        ]
      },
      faq: {
        title: "4. Häufig gestellte Fragen (FAQ)",
        items: [
          {
            q: "Was ist Generative Engine Optimization (GEO)?",
            a: "GEO bezeichnet die Optimierung von Inhalten, um von LLMs leicht erfasst, zusammengefasst und zitiert zu werden."
          },
          {
            q: "Wie funktioniert der Consensus Scorer?",
            a: "Er berechnet den Durchschnitt der Ergebnisse von Gemini, GPT und Claude, um Verzerrungen zu vermeiden."
          },
          {
            q: "Wie binde ich die FAQ-Schemata ein?",
            a: "Kopieren Sie den JSON-LD Code und fügen Sie ihn in den <head>-Bereich Ihrer Webseite ein."
          },
          {
            q: "Warum unterscheiden sich meine Ergebnisse zwischen verschiedenen KI-Engines (Gemini vs. ChatGPT)?",
            a: "Google Gemini stützt sich stark auf strukturierte Schema-Daten, Entity-Links und die Indexierung von Seiten mit hoher Autorität, während ChatGPT von OpenAI den Echtzeit-Web-Scraping-Konsens und nutzergenerierte Zitate (wie Reddit, Foren oder Trustpilot-Bewertungen) stärker gewichtet."
          },
          {
            q: "Was ist ein 'guter' GEO-Sichtbarkeitsscore?",
            a: "Ein Score von 0-50 weist auf eine hohe Zitatanfälligkeit hin, 50-70 ist ein moderater Benchmark, 70-85 steht für eine starke optimierte Präsenz und 85+ ist die marktführende Schwelle, bei der eine Marke konsistent als Hauptempfehlung genannt wird."
          },
          {
            q: "Wie oft sollte ich ein GEO Journey Audit durchführen?",
            a: "Wir empfehlen, Audits wöchentlich oder direkt nach größeren Inhaltsaktualisierungen/PR-Kampagnen durchzuführen, um zu überprüfen, ob sich die Crawl-Zustände und Zitiergewichte der KI-Modelle angepasst haben."
          },
          {
            q: "Unterstützt Enomai mehrsprachige Optimierung?",
            a: "Ja, die Plattform crawlt, generiert und validiert Q&As und Schema-Strukturen in allen 9 unterstützten Sprachen vollständig, um internationale Zitat-Footprints zu sichern."
          }
        ]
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
        title: "1. Over het Enomai AIO Platform",
        content: "Enomai AIO is een geavanceerd platform voor Generative Engine Optimization (GEO). Waar traditionele SEO uw website optimaliseert voor zoekmachines zoals Google, optimaliseert Enomai AIO de zichtbaarheid en citatiegraad van uw merk in AI-zoekmachines zoals Gemini, ChatGPT, Copilot en Grok."
      },
      marketingValue: {
        title: "2. Waarde voor Marketingteams",
        content: "AI-zoekmachines beantwoorden vragen direct, waardoor de doorklikratio afneemt. Met Enomai AIO kunnen marketeers merkreferenties in AI-samenvattingen veiligstellen, merkreputatie beschermen en gestructureerde gegevens genereren."
      },
      features: {
        title: "3. Belangrijkste Functies & Gebruikshandleiding",
        items: [
          {
            title: "GEO Journey Audit",
            icon: Compass,
            desc: "Voert multi-model audits uit om de technische toegankelijkheid, snippability, autoriteit en semantische relevantie te testen.",
            example: "Voorbeeld: Voer uw homepage-URL in (bijv. stripe.com). Het systeem simuleert crawls en geeft een GEO-score (0-100)."
          },
          {
            title: "Q&A Werkruimte",
            icon: BrainCircuit,
            desc: "Genereert semantische Q&A-paren die specifiek zijn ontworpen om door AI-zoekmodellen te worden opgepikt.",
            example: "Voorbeeld: Voer uw product-URL in. De AI genereert gerichte vragen en geciteerde antwoorden, exporteerbaar als FAQ JSON-LD."
          },
          {
            title: "Concurrentieopsporing",
            icon: Layers,
            desc: "Monitor de kans dat uw merk wordt geciteerd naast die van concurrenten voor belangrijke zoektermen.",
            example: "Voorbeeld: Maak een campagne aan om 'stripe.com' met 'paypal.com' te vergelijken op de zoekopdracht 'beste betaalplatform'."
          },
          {
            title: "Ontwikkelaars-API",
            icon: KeyRound,
            desc: "Integreer de GEO-scores rechtstreeks in uw marketing CI/CD-pipelines.",
            example: "Voorbeeld: Roep het endpoint /api/journey/run aan via een curl POST-verzoek."
          }
        ]
      },
      faq: {
        title: "4. Veelgestelde Vragen (FAQ)",
        items: [
          {
            q: "Wat is Generative Engine Optimization (GEO)?",
            a: "GEO is het optimaliseren van content om gemakkelijk te worden gevonden, samengevat en geciteerd door grote taalmodellen (LLM's)."
          },
          {
            q: "Hoe werkt de Consensus Scorer?",
            a: "Het aggregeert evaluaties van Gemini, GPT en Claude om specifieke model-bias te elimineren."
          },
          {
            q: "Hoe integreer ik de gegenereerde schema's?",
            a: "Kopieer de FAQ JSON-LD code en plak deze in de <head>-sectie van de betreffende pagina op uw site."
          },
          {
            q: "Waarom verschillen mijn scores tussen verschillende AI-engines (Gemini vs. ChatGPT)?",
            a: "Google Gemini leunt zwaar op gestructureerde schemagegevens, entiteitskoppelingen en paginaindexering met hoge autoriteit, terwijl ChatGPT van OpenAI meer gewicht toekent aan realtime webscraping-consensus en door gebruikers gegenereerde citaten (zoals Reddit, forums of Trustpilot-beoordelingen)."
          },
          {
            q: "Wat is een 'goede' GEO-zichtbaarheidsscore?",
            a: "Een score tussen 0-50 geeft een hoge citatiekwetsbaarheid aan, 50-70 is een gematigde benchmark, 70-85 vertegenwoordigt een sterke geoptimaliseerde aanwezigheid en 85+ is de marktleidende drempel waarbij een merk consistent als primaire aanbeveling wordt genoemd."
          },
          {
            q: "Hoe vaak moet ik een GEO Journey Audit uitvoeren?",
            a: "We raden aan om wekelijks audits uit te voeren of onmiddellijk na belangrijke contentupdates of PR-campagnes om te verifiëren of de AI-modellen hun citatiegewichten hebben aangepast."
          },
          {
            q: "Ondersteunt Enomai meertalige optimalisatie?",
            a: "Ja, het platform crawlt, genereert en valideert Q&A's en schemastructuren in alle 9 ondersteunde talen volledig om internationale citatie-footprints te garanderen."
          }
        ]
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
        title: "1. Enomai AIOプラットフォームについて",
        content: "Enomai AIOは、最先端の生成エンジン最適化（GEO）プラットフォームです。従来のSEOがGoogleなどのキーワードベースの検索エンジンに向けてウェブサイトを最適化したように、Enomai AIOはGemini、ChatGPT、Copilot、GrokなどのAI検索エンジンにおけるブランドの露出度、言及率、および引用密度を最適化します。"
      },
      marketingValue: {
        title: "2. マーケティングチームにもたらす価値",
        content: "AI検索エンジンはユーザーの質問に直接回答するため、従来の検索エンジンのクリック率が低下しています。Enomai AIOを使用することで、マーケティングチームはAI回答内のブランド引用を確保し、競合他社によるAIの誤情報を防ぎ、検索結果のシェアを維持できます。"
      },
      features: {
        title: "3. 主な機能と利用ガイド",
        items: [
          {
            title: "GEOジャーニー監査",
            icon: Compass,
            desc: "マルチモデル監査を実施し、アクセシビリティ、スニップのしやすさ、トピックの専門性、および意味的関連性を評価します。",
            example: "例: ホームページのURL（例：stripe.com）を入力すると、システムがクロールをシミュレートし、GEOスコア（0〜100）を返します。"
          },
          {
            title: "Q&Aワークスペース",
            icon: BrainCircuit,
            desc: "AI検索エンジンモデルのデータ検索アルゴリズムに最適化されたQ&Aペアを自動生成します。",
            example: "例: 製品URLを入力すると、AIが引用元付きのQ&Aペアを生成し、FAQ JSON-LDやTXT形式で書き出せます。"
          },
          {
            title: "競合トラック",
            icon: Layers,
            desc: "主要な検索キーワードにおける、自社と競合のAI引用確率をダッシュボード上で並べて比較・監視します。",
            example: "例: 「最適なオンライン決済プラットフォーム」という質問に対し、stripe.comとpaypal.comを比較するキャンペーンを作成します。"
          },
          {
            title: "開発者向けAPI",
            icon: KeyRound,
            desc: "Enomai AIOのエンジンシミュレーションスコアを、マーケティングCI/CDラインに直接統合します。",
            example: "例: curlを使用したPOSTリクエストで /api/journey/run エンドポイントを呼び出し、ヘルスチェックを自動化します。"
          }
        ]
      },
      faq: {
        title: "4. よくある質問 (FAQ)",
        items: [
          {
            q: "生成エンジン最適化（GEO）とは何ですか？",
            a: "GEOとは、大規模言語モデル（LLM）やAIアシスタントに情報が抽出・要約・引用されやすくなるよう、コンテンツを最適化することです。"
          },
          {
            q: "コンセンサススコアラーはどのように機能しますか？",
            a: "Gemini、GPT、Claudeの評価データを統合し、特定のAIモデルに依存する偏りを排除して平均値を算出します。"
          },
          {
            q: "生成されたスキーマを埋め込むにはどうすればよいですか？",
            a: "生成されたFAQのJSON-LDコードをコピーし、ウェブサイトの該当ページの<head>タグ内に貼り付けてください。"
          },
          {
            q: "AIエンジン（GeminiとChatGPTなど）によってGEOスコアが異なるのはなぜですか？",
            a: "Google Geminiは、構造化スキーマデータ、エンティティのリンク、およびドメインの権威性を重視しますが、OpenAIのChatGPTは、リアルタイムウェブスクレイピングのコンセンサスやユーザー生成コンテンツ（Reddit、フォーラム、Trustpilotのレビューなど）の引用比重を高く評価するためです。"
          },
          {
            q: "「良い」GEOスコアの基準は何ですか？",
            a: "0〜50は引用の露出度が非常に低く脆弱な状態、50〜70は一般的な標準ベンチマーク、70〜85は最適化が十分に機能している状態、85以上は業界トップクラスの推奨ソースとしてAI検索に選ばれている状態を示します。"
          },
          {
            q: "GEOジャーニー監査はどのくらいの頻度で実行すべきですか？",
            a: "AIモデルのクロール状態や引用重みがコンテンツの変更に追従しているか検証するため、毎週の実行、または主要なコンテンツ更新やPRキャンペーンの直後に実行することをお勧めします。"
          },
          {
            q: "Enomaiは多言語での最適化をサポートしていますか？",
            a: "はい、当プラットフォームはサポートされている9つの言語すべてにおいて、Q&Aペアの抽出、生成、およびスキーマの検証を完全にサポートし、グローバルな引用獲得を支援します。"
          }
        ]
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
        title: "1. 关于 Enomai AIO 平台",
        content: "Enomai AIO 是一个前沿的生成式引擎优化（GEO）平台。正如传统 SEO 针对 Google 等关键词索引引擎优化网站一样，Enomai AIO 旨在优化品牌在人工智能搜索引擎（包括 Gemini, ChatGPT, Copilot, Grok）中的曝光率、品牌提及率及引用密度。"
      },
      marketingValue: {
        title: "2. 营销团队的核心价值",
        content: "AI 引擎能直接回答用户查询，使得传统搜索的点击率下降。使用 Enomai AIO，营销团队可以：在 AI 的摘要回答中锁定品牌引用，防止竞品误导，持续监控竞争对手的 AI 引用占比，并生成 AI 引擎优先收录的结构化数据。"
      },
      features: {
        title: "3. 核心功能及使用指南",
        items: [
          {
            title: "GEO 旅程审计 (GEO Journey)",
            icon: Compass,
            desc: "进行多模型技术审计，评估技术可访问性、内容易剪辑度、主题权威性及语义相关性。",
            example: "示例：提交您的官网地址（如 stripe.com），系统将模拟爬取并返回综合 GEO 评分卡（0-100）及优化方案。"
          },
          {
            title: "智能问答空间 (Q&A Workspace)",
            icon: BrainCircuit,
            desc: "生成专为 AI 检索模型设计的语义化问答对，并经过事实校验。",
            example: "示例：输入产品链接。AI 会生成包含引用来源的问答对，支持一键导出为 FAQ JSON-LD 或 TXT 格式。"
          },
          {
            title: "竞争对手监控 (Competitive Track)",
            icon: Layers,
            desc: "在关键搜索词下，实时监测您与行业竞品的 AI 引用率概率对比。",
            example: "示例：创建一个比较 'stripe.com' 与 'paypal.com' 在查询词 '最佳在线支付平台' 下的引用率监测项目。"
          },
          {
            title: "开发者 API",
            icon: KeyRound,
            desc: "将 Enomai AIO 的引擎仿真打分系统无缝嵌入您的营销工作流与代码中。",
            example: "示例：通过 POST 请求调用 /api/journey/run 接口，实现全自动化日常健康检查。"
          }
        ]
      },
      faq: {
        title: "4. 常见问题 (FAQ)",
        items: [
          {
            q: "什么是生成式引擎优化 (GEO)？",
            a: "GEO 是指优化网站内容结构，使其更容易被大语言模型（LLM）提取、概括并列为来源引用。"
          },
          {
            q: "共识打分器 (Consensus Scorer) 是如何工作的？",
            a: "它综合了 Gemini、GPT 和 Claude 的评分结果，平均误差，排除单一模型的偏见。"
          },
          {
            q: "如何植入生成的 FAQ 结构化数据？",
            a: "复制生成的 FAQ JSON-LD 标签，并将其粘贴进您网站相应页面的 <head> 标签中。"
          },
          {
            q: "为什么我的得分在不同的 AI 引擎中存在差异（例如 Gemini 与 ChatGPT）？",
            a: "Google Gemini 极度依赖结构化 Schema 数据、实体链接和高权威域名页面收录；而 OpenAI 的 ChatGPT 则更看重实时网络爬取的社会共识和用户生成内容引用（如 Reddit 社区讨论、行业论坛或 Trustpilot 评分）。"
          },
          {
            q: "怎样的 GEO 可见度得分才算是一个“好”的分数？",
            a: "0-50 分表示品牌引用极易被竞争对手替代；50-70 分为标准基准水平；70-85 分代表品牌建立了稳固的优化存在感；85 分以上则是市场领先门槛，品牌会被 AI 搜索引擎持续作为首选权威推荐。"
          },
          {
            q: "我应该多频繁地运行一次 GEO 旅程审计？",
            a: "我们建议每周运行一次审计，或在重大官网内容更新、公关营销活动结束后立即运行，以验证各 AI 模型的索引状态和引用权重是否已对更新做出调整。"
          },
          {
            q: "Enomai 是否支持多语言优化？",
            a: "是的，平台完全支持在全部 9 种支持的语言下抓取、生成和校验 Q&A 问答对与 Schema 结构，以锁定国际化的 AI 引用版图。"
          }
        ]
      }
    }
  },
  hebrew: {
    dir: 'rtl',
    title: "מרכז תמיכה ותיעוד",
    subtitle: "למדו את אומנות האופטימיזציה למנועי בינה מלאכותית (GEO) ושפרו את נוכחות המותג שלכם בתוצאות החיפוש של AI.",
    searchPlaceholder: "חפש בתיעוד, תכונות או שאלות נפוצות...",
    languageLabel: "שפת הדף",
    tocTitle: "תוכן העניינים",
    sections: {
      platform: {
        title: "1. אודות פלטפורמת Enomai AIO",
        content: "Enomai AIO היא פלטפורמה מתקדמת לאופטימיזציה למנועי בינה מלאכותית (GEO). בדיוק כפי ש-SEO מסורתי ביצע אופטימיזציה לאתרים עבור מנועי מילות מפתח כמו גוגל, Enomai AIO משפרת את החשיפה, שיעור האזכור וצפיפות הציטוטים של המותג שלכם במנועי חיפוש מבוססי AI כגון Gemini, ChatGPT, Copilot ו-Grok."
      },
      marketingValue: {
        title: "2. הערך המופק לצוותי שיווק",
        content: "מנועי חיפוש מבוססי AI עונים ישירות על שאילתות משתמשים, דבר המפחית את שיעורי הקליקים המסורתיים. בעזרת Enomai AIO, צוותי שיווק יכולים: להבטיח אזכורים וציטוטים של המותג בסיכומים של ה-AI, להגן על מוניטין המותג מפני הזיות של מודלים מתחרים, ולייצר סכמות מובנות שהמנועים מעדיפים."
      },
      features: {
        title: "3. תכונות עיקריות ומדריך שימוש",
        items: [
          {
            title: "ביקורת GEO Journey",
            icon: Compass,
            desc: "מבצע ביקורות רב-מנועיות לבדיקת נגישות טכנולוגית, יכולת גזירת תוכן, סמכות נושאית ורלוונטיות סמנטית.",
            example: "דוגמה: שלחו את כתובת אתר הבית שלכם (למשל stripe.com). המערכת תבצע הדמיה ותחזיר כרטיס ניקוד GEO משולב (0-100) והמלצות לפעולה."
          },
          {
            title: "סביבת עבודה לשאלות ותשובות (Q&A)",
            icon: BrainCircuit,
            desc: "מייצר זוגות שאלות ותשובות סמנטיות שנבדקו עובדתית במיוחד כדי להתאים למודלי השליפה של מנועי AI.",
            example: "דוגמה: ספקו כתובת אתר של מוצר. ה-AI ייצור שאלות יעד ותשובות עם מקורות, שתוכלו לייצא כסכמות FAQ JSON-LD או קבצי טקסט."
          },
          {
            title: "מעקב תחרותי",
            icon: Layers,
            desc: "מאפשר לכם לנטר את הסתברות הציטוט של המותג שלכם לצד המתחרים בתעשייה על שאילתות מפתח.",
            example: "דוגמה: צרו קמפיין המשווה בין 'stripe.com' לבין 'paypal.com' עבור השאילתה 'פלטפורמת התשלומים המקוונת הטובה ביותר'."
          },
          {
            title: "API למפתחים",
            icon: KeyRound,
            desc: "שלבו את סימולציית המנוע וציוני המדדים של Enomai AIO ישירות בתהליכי הפיתוח והשיווק שלכם.",
            example: "דוגמה: פנו אל נקודת הקצה /api/journey/run באמצעות בקשת POST ב-curl כדי לאוטם בדיקות תקינות."
          }
        ]
      },
      faq: {
        title: "4. שאלות נפוצות (FAQ)",
        items: [
          {
            q: "מה זה אופטימיזציה למנועי בינה מלאכותית (GEO)?",
            a: "GEO היא הפרקטיקה של התאמת תוכן כך שמודלי שפה גדולים (LLMs) ועוזרי חיפוש יוכלו לשלוף, לסכם ולצטט אותו בקלות."
          },
          {
            q: "כיצד עובד ה-Consensus Scorer?",
            a: "הוא מאחד וממוצע את הערכות הניקוד ממספר נקודות קצה של מודלים (Gemini, GPT ו-Claude) כדי למנוע הטיות ספציפיות למודל בודד."
          },
          {
            q: "כיצד אני מטמיע את הסכמות שנוצרו?",
            a: "העתיקו את קוד ה-FAQ JSON-LD שנוצר והדביקו אותו בתוך תגית ה-<head> של הדף הרלוונטי באתר שלכם."
          },
          {
            q: "מדוע הציונים שלי שונים בין מנועי AI שונים (Gemini לעומת ChatGPT)?",
            a: "Google Gemini מסתמך במידה רבה על נתוני סכמה מובנים, קישורי ישויות ואינדוקס דפים בעלי סמכות גבוהה, בעוד ש-ChatGPT של OpenAI מעניק משקל רב יותר לקונצנזוס סריקה בזמן אמת וציטוטי גולשים (כמו Reddit, פורומים או חוות דעת ב-Trustpilot)."
          },
          {
            q: "מה נחשב לציון נראות GEO 'טוב'?",
            a: "ציון בין 0-50 מצביע על פגיעות ציטוט גבוהה, 50-70 הוא מדד ממוצע, 70-85 מייצג נוכחות מותאמת חזקה, ו-85+ הוא רף מוביל שבו המותג מוזכר באופן עקבי כהמלצה ראשית."
          },
          {
            q: "באיזו תדירות מומלץ להריץ ביקורת GEO Journey?",
            a: "אנו ממליצים להריץ ביקורות על בסיס שבוعي או מיד לאחר עדכוני תוכן גדולים וקמפיינים יחסי ציבור כדי לוודא שאינדקס מודלי ה-AI ומשקلي הציטוטים התעדכנו בהתאם."
          },
          {
            q: "האם Enomai תומכת באופטימיזציה רב-לשונית?",
            a: "כן, הפלטפורמה סורקת, מייצרת ומאמתת באופן מלא שאלות ותשובות ומבני סכמה בכל 9 השפות הנתמכות כדי להבטיح נוכחות ציטوتים בינלאומית."
          }
        ]
      }
    }
  },
  arabic: {
    dir: 'rtl',
    title: "مركز الدعم والتوثيق",
    subtitle: "أتقن فن تحسين محركات البحث التوليدية (GEO) وعزز حضور علامتك التجارية في محركات البحث الذكية.",
    searchPlaceholder: "ابحث في المستندات، الميزات، أو الأسئلة الشائعة...",
    languageLabel: "لغة الصفحة",
    tocTitle: "جدول المحتويات",
    sections: {
      platform: {
        title: "1. حول منصة Enomai AIO",
        content: "منصة Enomai AIO هي نظام متطور لتحسين محركات البحث التوليدية (GEO). تماماً كما عمل الـ SEO التقليدي على تهيئة موقعك لمحركات الكلمات المفتاحية مثل Google، تعمل منصتنا على تحسين ظهور علامتك التجارية ومعدل ذكرها وكثافة الاقتباسات في محركات البحث المدعومة بالذكاء الاصطناعي مثل Gemini وChatGPT وCopilot وGrok."
      },
      marketingValue: {
        title: "2. القيمة المضافة لفرق التسويق",
        content: "تجيب محركات الذكاء الاصطناعي على أسئلة المستخدمين مباشرة، مما يقلل معدل النقرات التقليدي. باستخدام Enomai AIO، يمكن لفرق التسويق: تأمين اقتباسات العلامة التجارية في ملخصات الذكاء الاصطناعي، حماية سمعة العلامة التجارية من الهلوسة التنافسية، وإنشاء مخططات البيانات الهيكلية المفضلة للمحركات."
      },
      features: {
        title: "3. الميزات الرئيسية ودليل الاستخدام",
        items: [
          {
            title: "تدقيق رحلة GEO (GEO Journey)",
            icon: Compass,
            desc: "إجراء تدقيق متعدد النماذج لفحص إمكانية الوصول الفني، وقابلية الاقتطاف، وسلطة الموضوع، والملاءمة الدلالية.",
            example: "مثال: أدخل رابط صفحتك الرئيسية (مثل stripe.com). يقوم النظام بمحاكاة الزحف وإرجاع بطاقة نقاط GEO شاملة (0-100) وخطط العمل المقترحة."
          },
          {
            title: "مساحة عمل الأسئلة والأجوبة (Q&A)",
            icon: BrainCircuit,
            desc: "إنشاء أزواج أسئلة وأجوبة دلالية تم التحقق من صحتها خصيصاً لتلبية متطلبات محركات الذكاء الاصطناعي.",
            example: "مثال: قدم رابط المنتج الخاص بك. سيقوم الذكاء الاصطناعي بإنشاء أسئلة وأجوبة مقتبسة يمكنك تصديرها كأكواد FAQ JSON-LD أو ملفات نصية."
          },
          {
            title: "التتبع التنافسي",
            icon: Layers,
            desc: "مراقبة نسبة احتمالية اقتباس علامتك التجارية جنباً إلى جنب مع المنافسين لطلبات البحث الرئيسية.",
            example: "مثال: أنشئ حملة لمقارنة 'stripe.com' مع 'paypal.com' عند البحث عن 'أفضل منصة دفع إلكتروني'."
          },
          {
            title: "واجهة برمجة التطبيقات للمطورين (API)",
            icon: KeyRound,
            desc: "دمج محاكاة محركات البحث ونقاط المقاييس من Enomai AIO مباشرة في خطوط عمل التسويق الرقمي الخاصة بك.",
            example: "مثال: استعلم عن نقطة النهاية /api/journey/run عبر طلب POST باستخدام curl لأتمتة فحوصات الصحة الدورية."
          }
        ]
      },
      faq: {
        title: "4. الأسئلة الشائعة (FAQ)",
        items: [
          {
            q: "ما هو تحسين محركات البحث التوليدية (GEO)؟",
            a: "GEO هو ممارسة تهيئة وتنسيق المحتوى ليسهل استرجاعه وتلخيصه والاقتباس منه بواسطة نماذج اللغة الكبيرة (LLMs) ومساعدي البحث الذكي."
          },
          {
            q: "كيف يعمل مقيم التوافق (Consensus Scorer)؟",
            a: "يقوم بتجميع متوسط نتائج التقييم من نماذج متعددة (Gemini وGPT وClaude) لإلغاء أي تحيز خاص بنموذج فردي."
          },
          {
            q: "كيف أقوم بدمج المخططات الناتجة؟",
            a: "انسخ كود FAQ JSON-LD الناتج والصقه داخل وسم <head> للصفحة المقابلة في موقعك."
          },
          {
            q: "لماذا تختلف درجاتي باختلاف محركات الذكاء الاصطناعي (Gemini مقابل ChatGPT)؟",
            a: "يعتمد Google Gemini بشكل كبير على بيانات المخطط المنظم (Schema)، وروابط الكيانات، وفهرسة الصفحات ذات السلطة العالية، بينما يعطي ChatGPT من OpenAI وزناً أكبر للاقتباسات التوليدية من الويب وتوصيات المستخدمين (مثل Reddit، المنتديات، وتقييمات Trustpilot)."
          },
          {
            q: "ما هي الدرجة التي تعتبر 'جيدة' لظهور GEO؟",
            a: "تشير الدرجة بين 0-50 إلى ضعف شديد في الاقتباس، ومن 50-70 تعتبر معياراً متوسطاً، وتمثل الدرجة من 70-85 حضوراً قوياً ومحسناً، وتعتبر 85+ عتبة ريادية في السوق حيث يتم ترشيح العلامة التجارية باستمرار كأولوية."
          },
          {
            q: "كم مرة يجب أن أقوم بإجراء تدقيق رحلة GEO؟",
            a: "نوصي بإجراء عمليات التدقيق أسبوعياً أو فوراً بعد تحديثات المحتوى الرئيسية أو الحملات الإعلانية للتحقق من أن خوارزميات محركات الذكاء الاصطناعي قد استوعبت التعديلات الجغرافية."
          },
          {
            q: "هل تدعم منصة Enomai تحسين المحتوى متعدد اللغات؟",
            a: "نعم، تقوم المنصة بسحب وتوليد والتحقق من صحة الأسئلة والأجوبة ومخططات البيانات الهيكلية بجميع اللغات التسع المدعومة لتأمين حصتك من الاقتباسات الدولية."
          }
        ]
      }
    }
  }
};

export default function HelpPage() {
  const [lang, setLang] = useState('english');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFaq, setExpandedFaq] = useState({});

  const t = TRANSLATIONS[lang] || TRANSLATIONS.english;
  const isRTL = t.dir === 'rtl';

  const toggleFaq = (index) => {
    setExpandedFaq(prev => ({ ...prev, [index]: !prev[index] }));
  };

  // Filter content based on search query
  const filteredFeatures = useMemo(() => {
    const baseItems = t.sections.features.items.filter(item => item.icon !== Layers && item.icon !== KeyRound);
    if (!searchQuery.trim()) return baseItems;
    const query = searchQuery.toLowerCase();
    return baseItems.filter(item => 
      item.title.toLowerCase().includes(query) || 
      item.desc.toLowerCase().includes(query) ||
      item.example.toLowerCase().includes(query)
    );
  }, [searchQuery, t]);

  const filteredFaqs = useMemo(() => {
    if (!searchQuery.trim()) return t.sections.faq.items;
    const query = searchQuery.toLowerCase();
    return t.sections.faq.items.filter(item => 
      item.q.toLowerCase().includes(query) || 
      item.a.toLowerCase().includes(query)
    );
  }, [searchQuery, t]);

  const handleScrollTo = (id) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-8 text-left" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Header and Language Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/5 pb-6">
        <div className="space-y-1 max-w-xl">
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
            <HelpCircle className="w-8 h-8 text-primary" />
            {t.title}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            {t.subtitle}
          </p>
        </div>

        {/* Language selector */}
        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 shrink-0">
          <Languages className="w-4 h-4 text-primary shrink-0" />
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{t.languageLabel}:</span>
          <select 
            value={lang} 
            onChange={(e) => {
              setLang(e.target.value);
              setSearchQuery('');
            }}
            className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer pr-4"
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

      {/* Main Grid: Index (TOC) and Content */}
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        
        {/* Table of Contents Index */}
        <div className="lg:col-span-3 space-y-4 lg:sticky lg:top-8">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" />
              {t.tocTitle}
            </h4>
            <ul className="space-y-2.5 text-xs font-semibold">
              <li>
                <button 
                  onClick={() => handleScrollTo('section-platform')}
                  className="text-slate-600 dark:text-slate-400 hover:text-primary transition-colors text-left w-full"
                >
                  {t.sections.platform.title}
                </button>
              </li>
              <li>
                <button 
                  onClick={() => handleScrollTo('section-value')}
                  className="text-slate-600 dark:text-slate-400 hover:text-primary transition-colors text-left w-full"
                >
                  {t.sections.marketingValue.title}
                </button>
              </li>
              <li>
                <button 
                  onClick={() => handleScrollTo('section-features')}
                  className="text-slate-600 dark:text-slate-400 hover:text-primary transition-colors text-left w-full"
                >
                  {t.sections.features.title}
                </button>
              </li>
              <li>
                <button 
                  onClick={() => handleScrollTo('section-faq')}
                  className="text-slate-600 dark:text-slate-400 hover:text-primary transition-colors text-left w-full"
                >
                  {t.sections.faq.title}
                </button>
              </li>
            </ul>
          </div>

          {/* Value Indicator Box */}
          <div className="bg-primary/5 dark:bg-primary/10 border border-primary/10 rounded-2xl p-5 space-y-2.5">
            <h5 className="text-xs font-bold text-primary flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" />
              GEO Marketing Value
            </h5>
            <p className="text-[11px] text-slate-550 dark:text-slate-400 leading-relaxed">
              Enomai AIO translates raw LLM citations into direct marketing analytics, safeguarding your competitive Share of Voice inside digital assistant interfaces.
            </p>
          </div>
        </div>

        {/* Content Panel */}
        <div className="lg:col-span-9 space-y-8">
          
          {/* Search bar */}
          <div className="relative">
            <Search className={`absolute ${isRTL ? 'right-4' : 'left-4'} top-3.5 w-5 h-5 text-slate-400`} />
            <input 
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className={`w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-3 ${isRTL ? 'pr-12 pl-4' : 'pl-12 pr-4'} text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-primary transition-colors shadow-sm`}
            />
          </div>

          {/* Section 1: Platform About */}
          <div id="section-platform" className="glass-panel rounded-2xl p-6 space-y-3 scroll-mt-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t.sections.platform.title}</h3>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {t.sections.platform.content}
            </p>
          </div>

          {/* Section 2: Marketing Value */}
          <div id="section-value" className="glass-panel rounded-2xl p-6 space-y-3 scroll-mt-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t.sections.marketingValue.title}</h3>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {t.sections.marketingValue.content}
            </p>
          </div>

          {/* Section 3: Features Description */}
          <div id="section-features" className="space-y-4 scroll-mt-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white px-2">{t.sections.features.title}</h3>
            
            {filteredFeatures.length === 0 ? (
              <p className="text-xs text-slate-500 italic px-2">No matching features found.</p>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {filteredFeatures.map((item, idx) => {
                  const Icon = item.icon || Compass;
                  return (
                    <div key={idx} className="glass-panel rounded-2xl p-6 space-y-3 flex flex-col justify-between hover:border-slate-300 dark:hover:border-white/10 transition-colors">
                      <div className="space-y-2">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
                            <Icon className="w-4.5 h-4.5" />
                          </div>
                          <h4 className="font-bold text-sm text-slate-900 dark:text-white">{item.title}</h4>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {item.desc}
                        </p>
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-white/5 text-[11px] text-slate-550 dark:text-slate-300 font-mono">
                        {item.example}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 4: FAQs */}
          <div id="section-faq" className="space-y-4 scroll-mt-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white px-2">{t.sections.faq.title}</h3>

            {filteredFaqs.length === 0 ? (
              <p className="text-xs text-slate-500 italic px-2">No matching questions found.</p>
            ) : (
              <div className="space-y-2.5">
                {filteredFaqs.map((faq, idx) => {
                  const isExpanded = !!expandedFaq[idx];
                  return (
                    <div key={idx} className="glass-panel rounded-2xl overflow-hidden transition-all duration-200">
                      <button 
                        onClick={() => toggleFaq(idx)}
                        className="w-full p-5 flex items-center justify-between text-left gap-4 hover:bg-slate-100/40 dark:hover:bg-white/5 transition-colors"
                      >
                        <span className="font-bold text-xs text-slate-800 dark:text-slate-200">{faq.q}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="px-5 pb-5 pt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-250/30 dark:border-white/5 animate-fade-in">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

      </div>

      {/* Footer */}
      <footer className="mt-12 pt-8 pb-4 border-t border-slate-200/50 dark:border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 w-full">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-primary flex items-center justify-center font-black text-white text-xs shadow-md shadow-primary/25">E</div>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Enomai AIO</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <a href="mailto:isaacb@teddybear.today" className="hover:text-primary transition-colors flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5" />
            <span>isaacb@teddybear.today</span>
          </a>
          <a href="https://wa.me/19406042799" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" />
            <span>WhatsApp Support</span>
          </a>
        </div>
        <p className="text-[10px] text-slate-400 dark:text-slate-650">
          &copy; 2026 Enomai AIO. All rights reserved.
        </p>
      </footer>
    </div>
  );
}
