import { VStack, Text } from '@loom/primitives'
export interface PracticePromptProps { source: string; scaffold: string; instruction: string }
export const loom = { id: 'cmp_lilt_practice_prompt', version: '1.0.0' } as const
export function PracticePrompt({ source, scaffold, instruction }: PracticePromptProps) {
  return <VStack gap={4} align="center" width="fill">
    <Text typography="display" color="textPrimary" align="center">{source}</Text>
    <Text typography="body" color="textMuted" align="center">{scaffold}</Text>
    <Text typography="caption" color="textMuted" align="center">{instruction}</Text>
  </VStack>
}
