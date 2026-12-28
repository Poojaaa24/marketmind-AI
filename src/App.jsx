import { useEffect, useState } from 'react'
import './App.css'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import DashboardPreview from './components/DashboardPreview'
import Features from './components/Features'
import About from './components/About'
import ContactSection from './components/ContactSection'
import Footer from './components/Footer'
import WorkspaceShell from './components/WorkspaceShell'

function App() {
  const [view, setView] = useState(() =>
    window.location.hash === '#workspace' ? 'workspace' : 'landing'
  )

  useEffect(() => {
    const onHashChange = () => {
      setView(window.location.hash === '#workspace' ? 'workspace' : 'landing')
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const openWorkspace = () => {
    window.location.hash = 'workspace'
    setView('workspace')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const backToSite = () => {
    window.location.hash = 'home'
    setView('landing')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (view === 'workspace') {
    return <WorkspaceShell onBackToSite={backToSite} />
  }

  return (
    <div className="app-shell">
      <Navbar onOpenWorkspace={openWorkspace} />
      <main className="main-content">
        <Hero onOpenWorkspace={openWorkspace} />
        <DashboardPreview />
        <Features />
        <About />
        <ContactSection />
      </main>
      <Footer onOpenWorkspace={openWorkspace} />
    </div>
  )
}

export default App
