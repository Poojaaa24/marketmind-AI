import './App.css'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import DashboardPreview from './components/DashboardPreview'
import Features from './components/Features'
import About from './components/About'
import ContactSection from './components/ContactSection'
import Footer from './components/Footer'

function App() {
  return (
    <div className="app-shell">
      <Navbar />
      <main className="main-content">
        <Hero />
        <DashboardPreview />
        <Features />
        <About />
        <ContactSection />
      </main>
      <Footer />
    </div>
  )
}

export default App
