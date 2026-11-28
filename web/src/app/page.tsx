import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { APP_NAME } from '../config';
import { PROMESA, TITULAR } from '../lib/site';

/**
 * Portada provisional: nombre, titular y promesa del producto (docs/DESIGN.md, «Portada»). La demo en
 * directo, «Quedada rápida» y el resto de módulos llegan con el corte 4 del PRD.
 */
export default function Home() {
  return (
    <VStack gap={4}>
      <Heading level={1}>{APP_NAME}</Heading>
      <Card>
        <VStack gap={3}>
          <Heading level={2}>{TITULAR}</Heading>
          <Text as="p">{PROMESA}</Text>
          <Text type="supporting" as="p">Gratis · sin cuenta · en tu ordenador</Text>
        </VStack>
      </Card>
    </VStack>
  );
}
