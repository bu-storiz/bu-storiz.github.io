import type { QuizMode } from '../types/quiz'
export const modes: { id: QuizMode; title: string; description: string }[] = [
{id:'learning',title:'Обучение',description:'По порядку, с разбором каждого ответа'},
{id:'exam',title:'Экзамен',description:'Случайные вопросы, результат в конце'},
{id:'difficult',title:'Сложные',description:'Только отмеченные вами вопросы'},
{id:'mistakes',title:'Ошибки',description:'Вопросы, на которые вы отвечали неверно'}]
