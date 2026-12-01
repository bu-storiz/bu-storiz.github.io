import { useState } from 'react'
import { makePrompt } from '../lib/promptTemplate'

export default function PromptGenerator() {
  const [topic, setTopic] = useState('Медицина')
  const [count, setCount] = useState(25)
  const [sorted, setSorted] = useState(false)
  const [message, setMessage] = useState('')
  const [instructionsOpen, setInstructionsOpen] = useState(false)
  const prompt = makePrompt(topic, count, sorted)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      setMessage('Промпт скопирован')
    } catch {
      const box = document.createElement('textarea')
      box.value = prompt
      box.style.position = 'fixed'
      box.style.opacity = '0'
      document.body.append(box)
      box.select()
      const ok = document.execCommand('copy')
      box.remove()
      setMessage(ok ? 'Промпт скопирован' : 'Не удалось скопировать')
    }
  }

  return <section className="card prompt-card">
    <h2>Генератор запроса</h2>
    <div className="prompt-instructions">
      <button type="button" className="prompt-instructions-toggle" aria-expanded={instructionsOpen} aria-controls="prompt-instructions-content" onClick={() => setInstructionsOpen(open => !open)}>
        <span>Как создать квиз — пошаговая инструкция</span><span className="prompt-instructions-icon" aria-hidden="true">＋</span>
      </button>
      <div id="prompt-instructions-content" className={'prompt-instructions-panel' + (instructionsOpen ? ' is-open' : '')} aria-hidden={!instructionsOpen}>
        <div className="prompt-instructions-content">
          <ol>
            <li>Введите название темы или учебного предмета.</li>
            <li>Выберите готовое количество вопросов или укажите своё число N.</li>
            <li>Откройте ChatGPT или Claude и прикрепите исходный файл, который нужно превратить в квиз.</li>
            <li>Скопируйте промпт ниже и отправьте его вместе с файлом.</li>
            <li>Скопируйте полученный JSON и импортируйте его через область загрузки выше.</li>
          </ol>
        </div>
      </div>
    </div>
    <label className="field">Тема<input value={topic} onChange={event => setTopic(event.target.value)}/></label>
    <div className="row prompt-controls">
      {[15,25,30,50].map(number => <button type="button" className={'btn ' + (count === number ? 'primary' : '')} key={number} onClick={() => setCount(number)}>{number}</button>)}
      <label className="prompt-count"><span aria-hidden="true">N</span><input aria-label="Количество вопросов" type="number" min="1" max="5000" value={count} onChange={event => setCount(Math.max(1,Math.min(5000,Number(event.target.value)||1)))}/></label>
      <label className="prompt-sort"><input type="checkbox" checked={sorted} onChange={event => setSorted(event.target.checked)}/> Сортировать по темам</label>
    </div>
    <div className="prompt-preview"><textarea className="prompt-output" aria-label="Сформированный промпт — только для чтения" readOnly value={prompt}/></div>
    <div className="row prompt-footer"><button type="button" className="btn primary" onClick={() => void copy()}>Копировать промпт</button>{message && <small role="status">{message}</small>}</div>
  </section>
}
