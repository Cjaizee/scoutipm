import { createContext, useContext, useState, useEffect } from 'react'
import { apiFetch } from './api.js'

const DICT = {
  en: {
    newReport: 'New Report',
    dashboard: 'Dashboard',
    adminDashboard: 'Admin Dashboard',
    reports: 'Reports',
    fields: 'Fields',
    aiReview: 'AI Review',
    profile: 'Profile',
    logout: 'Log out',
    dashSubAdmin: 'Overview of reports, scouts, and AI diagnosis quality',
    dashSubUser: 'Summary of all field reports shared by scouts',
    reportsSub: 'Shared activity log - all scouts can see all reports',
    fieldsSub: 'Fields shared by your cooperative. Only admins can edit or delete.',
    allCrops: 'All crops',
    crop: 'Crop',
    startDate: 'Start date',
    endDate: 'End date',
    totalReports: 'TOTAL REPORTS',
    highSeverity: 'HIGH-SEVERITY CASES',
    activeScouts: 'ACTIVE SCOUTS',
    avgConfidence: 'AVG. AI CONFIDENCE',
    lowConfidence: 'LOW CONFIDENCE',
    failedDiagnoses: 'FAILED DIAGNOSES',
    reportsOverTime: 'Reports over time',
    reportsByPest: 'Reports by pest type',
    reportsByCrop: 'Reports by crop',
    reportsMap: 'Reports map',
    highSeverityCases: 'High-severity cases',
    viewAllReports: 'View all reports',
    submitAnalyze: 'Submit & Analyze',
    cancel: 'Cancel',
    saveField: 'Save field',
  },
  tl: {
    newReport: 'Bagong Ulat',
    dashboard: 'Dashboard',
    adminDashboard: 'Admin Dashboard',
    reports: 'Mga Ulat',
    fields: 'Mga Bukid',
    aiReview: 'Pagsusuri ng AI',
    profile: 'Profile',
    logout: 'Mag-log out',
    dashSubAdmin: 'Pangkalahatang-ideya ng mga ulat, scout, at kalidad ng pagsusuri ng AI',
    dashSubUser: 'Buod ng lahat ng ulat sa bukid na ibinahagi ng mga scout',
    reportsSub: 'Pinagsasaluhang talaan - nakikita ng lahat ng scout ang lahat ng ulat',
    fieldsSub: 'Mga bukid ng kooperatiba. Tanging mga admin ang maaaring mag-edit o magbura.',
    allCrops: 'Lahat ng pananim',
    crop: 'Pananim',
    startDate: 'Petsa ng simula',
    endDate: 'Petsa ng pagtatapos',
    totalReports: 'KABUUANG ULAT',
    highSeverity: 'MALALANG KASO',
    activeScouts: 'AKTIBONG SCOUT',
    avgConfidence: 'KARANIWANG KUMPIYANSA NG AI',
    lowConfidence: 'MABABANG KUMPIYANSA',
    failedDiagnoses: 'NABIGONG PAGSUSURI',
    reportsOverTime: 'Mga ulat sa paglipas ng panahon',
    reportsByPest: 'Mga ulat ayon sa uri ng peste',
    reportsByCrop: 'Mga ulat ayon sa pananim',
    reportsMap: 'Mapa ng mga ulat',
    highSeverityCases: 'Mga malalang kaso',
    viewAllReports: 'Tingnan lahat ng ulat',
    submitAnalyze: 'Ipasa at Suriin',
    cancel: 'Kanselahin',
    saveField: 'I-save ang bukid',
  },
}

const LangContext = createContext({
  lang: 'en',
  setLang: () => {},
  t: (k) => DICT.en[k] || k,
})

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem('scoutipm_lang') || 'en')

  useEffect(() => {
    if (localStorage.getItem('scoutipm_lang')) return
    apiFetch('/auth/config')
      .then((cfg) => {
        if (cfg?.defaultInterfaceLang === 'tl' || cfg?.defaultInterfaceLang === 'en') {
          setLangState(cfg.defaultInterfaceLang)
        }
      })
      .catch(() => {})
  }, [])

  function setLang(next) {
    setLangState(next)
    localStorage.setItem('scoutipm_lang', next)
  }

  function t(key) {
    return DICT[lang]?.[key] || DICT.en[key] || key
  }

  return (
    <LangContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LangContext.Provider>
  )
}

export function useLang() {
  return useContext(LangContext)
}