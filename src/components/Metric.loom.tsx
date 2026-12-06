import { VStack, Text } from '@loom/primitives'
export interface MetricProps { value: string; label: string }
export const loom = { id: 'cmp_lilt_metric', version: '1.0.0' } as const
export function Metric({ value, label }: MetricProps) {
  return <VStack gap={1}><Text typography="title" color="textPrimary">{value}</Text><Text typography="caption" color="textMuted">{label}</Text></VStack>
}
