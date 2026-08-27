import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// 主要语言随首屏加载，其余语言按需异步加载，避免把所有语言包都打进首屏 JS
import enTranslation from '../locales/en/translation.json';
import zhCNTranslation from '../locales/zh-CN/translation.json';

// 按需加载的语言包（webpack 会为每种语言单独分块）
const lazyLocaleLoaders = {
  tr: () => import('../locales/tr/translation.json'),
  'pt-BR': () => import('../locales/pt-BR/translation.json'),
  it: () => import('../locales/it/translation.json')
};

// 避免在服务器端重复初始化
const isServer = typeof window === 'undefined';
const i18nInstance = i18n.createInstance();

/** 若目标语言尚未加载，则异步加载语言包并注入 */
async function ensureLocaleLoaded(lng) {
  const loader = lazyLocaleLoaders[lng];
  if (!loader || i18nInstance.hasResourceBundle(lng, 'translation')) return false;
  const module_ = await loader();
  i18nInstance.addResourceBundle(lng, 'translation', module_.default || module_, true, true);
  return true;
}

// 仅在客户端初始化 i18next
if (!isServer && !i18nInstance.isInitialized) {
  i18nInstance
    // 检测用户语言
    .use(LanguageDetector)
    // 将 i18n 实例传递给 react-i18next
    .use(initReactI18next)
    // 初始化
    .init({
      resources: {
        en: {
          translation: enTranslation
        },
        zh: {
          translation: zhCNTranslation
        },
        'zh-CN': {
          translation: zhCNTranslation
        }
      },
      supportedLngs: ['en', 'zh', 'zh-CN', 'tr', 'pt-BR', 'it'],
      fallbackLng: 'en',
      debug: process.env.NODE_ENV === 'development',

      interpolation: {
        escapeValue: false // 不转义 HTML
      },

      // 检测用户语言的选项
      detection: {
        order: ['localStorage', 'navigator'],
        lookupLocalStorage: 'i18nextLng',
        caches: ['localStorage'],
        convertDetectedLanguage: lng => {
          if (!lng) return lng;
          const normalized = String(lng).toLowerCase();
          if (normalized === 'zh' || normalized.startsWith('zh-')) {
            return 'zh-CN';
          }
          return lng;
        }
      }
    });

  // 检测到的语言若属于按需加载语言，加载后刷新渲染
  const syncLazyLocale = lng => {
    ensureLocaleLoaded(lng).then(loaded => {
      if (loaded && i18nInstance.language === lng) {
        i18nInstance.changeLanguage(lng);
      }
    });
  };
  syncLazyLocale(i18nInstance.language);
  i18nInstance.on('languageChanged', syncLazyLocale);
}

export default i18nInstance;
