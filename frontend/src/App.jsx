import { useState,useEffect, useRef } from 'react'
import './App.css'

function App() {
  const [sentence, setSentence] = useState('')
  const [words, setWords] = useState([])
  const [selectedWord, setSelectedWord] = useState(null)
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  function handleSubmit(event) {
    event.preventDefault()
    setWords(sentence.trim().split(/\s+/).filter(Boolean))
    setSelectedWord(null)
  }

  try{
    const response = await fetch("/api/explain",{
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
      sentence: sentence,
      word: selectedWord,
}),
    });
    const data = await response.json();
    if(!response.ok){
      throw new Error(data.detail || "there has some error");
    }}
    catch(requesterror){
    setError(requestError.message || "Could not connect");
    }finally{
      setIsLoading(false);

    }
  }
  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Learn Words home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M4.5 5.5c2.8-.9 5.3-.5 7.5 1.2v12c-2.2-1.7-4.7-2.1-7.5-1.2v-12Z"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
              <path
                d="M19.5 5.5c-2.8-.9-5.3-.5-7.5 1.2v12c2.2-1.7 4.7-2.1 7.5-1.2v-12Z"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>Learn Words</span>
        </a>
        <span className="topbar-note">A calmer way to read</span>
      </header>

      <main className="main-content">
        <section className="intro" aria-labelledby="page-title">
          <p className="eyebrow">
            <span className="eyebrow-dot" aria-hidden="true" />
            READ AT YOUR OWN PACE
          </p>
          <h1 id="page-title">Learn Words</h1>
          <p className="intro-tagline">
            Every sentence, <span>one word at a time.</span>
          </p>
          <p className="intro-copy">
            Paste in a sentence, then select any word to focus on it.
          </p>
        </section>

        <section className="workspace" aria-label="Sentence word explorer">
          <form className="input-card" onSubmit={handleSubmit}>
            <label htmlFor="sentence-input">Your sentence</label>
            <textarea
              id="sentence-input"
              value={sentence}
              onChange={(event) => setSentence(event.target.value)}
              placeholder="Paste or type a sentence here..."
              rows={4}
            />
            <div className="input-footer">
              <span className="input-hint">Use a sentence, a quote, or a few lines of text.</span>
              <button className="submit-button" type="submit" disabled={!sentence.trim()}>
                Explore words
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path
                    d="M4 10h11m-4.5-4.5L15 10l-4.5 4.5"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </form>

          <section className="result-card" aria-labelledby="result-title" aria-live="polite">
            <div className="result-heading">
              <div>
                <p className="section-label">YOUR READING SPACE</p>
                <h2 id="result-title">Tap a word to select it</h2>
              </div>
              {words.length > 0 && (
                <span className="word-count">
                  {words.length} {words.length === 1 ? 'word' : 'words'}
                </span>
              )}
            </div>

            {words.length > 0 ? (
              <>
                <div className="word-list">
                  {words.map((word, index) => (
                    <button
                      className={`word-button${selectedWord?.index === index ? ' is-selected' : ''}`}
                      key={`${index}-${word}`}
                      type="button"
                      aria-pressed={selectedWord?.index === index}
                      onClick={() => setSelectedWord({ text: word, index })}
                    >
                      {word}
                    </button>
                  ))}
                </div>
                {selectedWord && (
                  <div className="selection-note">
                    <span className="selection-indicator" aria-hidden="true" />
                    <span>
                      Selected word <strong>{selectedWord.text}</strong>
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="empty-state">
                <span className="empty-icon" aria-hidden="true">
                  <svg viewBox="0 0 32 32" fill="none">
                    <path
                      d="M7 8.5h18M7 14.5h12M7 20.5h9"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                    <circle cx="23" cy="21" r="4" fill="currentColor" />
                  </svg>
                </span>
                <p>Your words will appear here</p>
                <span>Enter a sentence above and select Explore words.</span>
              </div>
            )}
          </section>
        </section>

        <footer className="page-footer">
          <span>Take your time. Notice every word.</span>
        </footer>
      </main>
    </div>
  )
}

export default App
