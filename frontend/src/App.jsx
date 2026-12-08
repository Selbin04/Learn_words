import { useRef, useState } from 'react'
import './App.css'

async function getHttpErrorMessage(response) {
  const responseText = await response.text()
  if (!responseText) {
    return `Request failed with status ${response.status}.`
  }

  try {
    const payload = JSON.parse(responseText)
    if (payload && typeof payload === 'object') {
      if (typeof payload.detail === 'string') return payload.detail
      if (payload.detail) return JSON.stringify(payload.detail)
      if (typeof payload.error === 'string') return payload.error
    }
  } catch (parseError) {
    if (!(parseError instanceof SyntaxError)) throw parseError
    return responseText
  }

  return responseText
}

function getSseContent(eventText) {
  const lines = eventText.split(/\r\n|\n|\r/)
  const eventName = lines
    .find((line) => line.startsWith('event:'))
    ?.slice(6)
    .trim()
  const dataLines = lines
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).replace(/^ /, ''))

  if (dataLines.length === 0) return ''

  const data = dataLines.join('\n')
  if (data.trim() === '[DONE]') return ''
  if (eventName === 'error') {
    let message = data || 'The explanation stream failed.'
    try {
      const payload = JSON.parse(data)
      const detail = payload?.detail ?? payload?.error?.message ?? payload?.error
      if (typeof detail === 'string') message = detail
    } catch (parseError) {
      if (!(parseError instanceof SyntaxError)) throw parseError
    }
    throw new Error(message)
  }

  try {
    const payload = JSON.parse(data)
    if (payload && typeof payload === 'object' && payload.error) {
      const message =
        typeof payload.error === 'string'
          ? payload.error
          : payload.error.message
      throw new Error(message || 'The explanation stream failed.')
    }
    if (typeof payload === 'string') return payload

    const content =
      payload?.choices?.[0]?.delta?.content ??
      payload?.choices?.[0]?.text ??
      payload?.text ??
      payload?.content ??
      payload?.response ??
      payload?.explanation
    return typeof content === 'string' ? content : ''
  } catch (parseError) {
    if (parseError instanceof SyntaxError) return data
    throw parseError
  }
}

async function readTextStream(stream, appendChunk) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let receivedText = false

  while (true) {
    const { value, done } = await reader.read()
    // Keep the decoder open between byte chunks so split UTF-8 characters are preserved.
    const text = decoder.decode(value, { stream: !done })
    if (text) {
      receivedText = true
      appendChunk(text)
    }
    if (done) break
  }

  if (!receivedText) {
    throw new Error('The response stream ended before an explanation was received.')
  }
}

async function readSseStream(stream, appendChunk) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let receivedText = false

  function dispatchEvent(eventText) {
    const text = getSseContent(eventText)
    if (text) {
      receivedText = true
      appendChunk(text)
    }
  }

  while (true) {
    const { value, done } = await reader.read()
    // SSE events can span multiple network chunks, so keep incomplete data in the buffer.
    buffer += decoder.decode(value, { stream: !done })
    const events = buffer.split(/\r\n\r\n|\n\n|\r\r/)
    buffer = events.pop() ?? ''

    for (const eventText of events) {
      dispatchEvent(eventText)
    }

    if (done) {
      if (buffer.trim()) dispatchEvent(buffer)
      break
    }
  }

  if (!receivedText) {
    throw new Error('The response stream ended before an explanation was received.')
  }
}

function App() {
  const [sentence, setSentence] = useState('')
  const [submittedSentence, setSubmittedSentence] = useState('')
  const [words, setWords] = useState([])
  const [selectedWord, setSelectedWord] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [explanation, setExplanation] = useState('')
  const requestInProgress = useRef(false)

  function handleSubmit(event) {
    event.preventDefault()
    setSubmittedSentence(sentence)
    setWords(sentence.trim().split(/\s+/).filter(Boolean))
    setSelectedWord(null)
    setExplanation('')
    setError('')
  }

  function handleSentenceChange(event) {
    setSentence(event.target.value)
    setSubmittedSentence('')
    setWords([])
    setSelectedWord(null)
    setExplanation('')
    setError('')
  }

  function handleWordSelect(word, index) {
    setSelectedWord({ text: word, index })
    setExplanation('')
    setError('')
  }

  async function handleExplain() {
    if (
      requestInProgress.current ||
      !submittedSentence.trim() ||
      !selectedWord
    ) {
      return
    }

    requestInProgress.current = true
    setIsLoading(true)
    setError('')
    setExplanation('')

    try {
      const response = await fetch('/api/explain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify({
          sentence: submittedSentence,
          word: selectedWord.text,
        }),
      })

      if (!response.ok) {
        throw new Error(await getHttpErrorMessage(response))
      }

      const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
      if (contentType.includes('application/json')) {
        const payload = await response.json()
        if (typeof payload.explanation !== 'string') {
          throw new Error('The backend response did not contain an explanation.')
        }
        setExplanation(payload.explanation)
        if (!payload.explanation) {
          throw new Error('The backend returned an empty explanation.')
        }
        return
      }

      if (!response.body) {
        throw new Error('The backend did not provide a readable response stream.')
      }

      const appendChunk = (chunk) => {
        setExplanation((currentExplanation) => currentExplanation + chunk)
      }

      if (contentType.includes('text/event-stream')) {
        await readSseStream(response.body, appendChunk)
      } else {
        await readTextStream(response.body, appendChunk)
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not connect to the explanation service.',
      )
    } finally {
      requestInProgress.current = false
      setIsLoading(false)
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
              onChange={handleSentenceChange}
              placeholder="Paste or type a sentence here..."
              rows={4}
              disabled={isLoading}
            />
            <div className="input-footer">
              <span className="input-hint">
                Use a sentence, a quote, or a few lines of text.
              </span>
              <button
                className="submit-button"
                type="submit"
                disabled={!sentence.trim() || isLoading}
              >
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

          <section className="result-card" aria-labelledby="result-title">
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
                      disabled={isLoading}
                      onClick={() => handleWordSelect(word, index)}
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
                <div className="word-action-row">
                  <span className="input-hint">
                    {selectedWord
                      ? 'Ready to explore this word in context.'
                      : 'Select a word to get its meaning in context.'}
                  </span>
                  <button
                    className="submit-button explain-button"
                    type="button"
                    disabled={!selectedWord || isLoading}
                    onClick={handleExplain}
                  >
                    {isLoading ? 'Explaining...' : 'Explain word'}
                    {isLoading ? (
                      <span className="button-spinner" aria-hidden="true" />
                    ) : (
                      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        <path
                          d="M10 3.5v13m-6.5-6.5h13"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                        />
                      </svg>
                    )}
                  </button>
                </div>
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

            {(isLoading || explanation || error) && (
              <section
                className="explanation-panel"
                aria-live="polite"
                aria-busy={isLoading}
                aria-label="Word explanation"
              >
                <h3>Explanation</h3>
                {explanation && (
                  <p className="explanation-text">
                    {explanation}
                    {isLoading && <span className="stream-cursor" aria-hidden="true" />}
                  </p>
                )}
                {isLoading && (
                  <p className="loading-message" role="status">
                    <span className="loading-spinner" aria-hidden="true" />
                    Generating explanation...
                  </p>
                )}
                {error && <p className="error-message" role="alert">{error}</p>}
              </section>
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
