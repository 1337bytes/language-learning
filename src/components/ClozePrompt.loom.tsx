import { PracticePrompt } from './PracticePrompt.loom'
export interface ClozePromptProps { sentence: string; translation: string }
export const loom = { id: 'cmp_lilt_cloze_prompt', version: '1.0.0' } as const
export function ClozePrompt({ sentence, translation }: ClozePromptProps) {
  return <PracticePrompt source={sentence} scaffold={translation} instruction="Type the missing word." />
}
