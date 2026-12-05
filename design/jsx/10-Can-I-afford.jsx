<Frame name="10 Can I afford" x={3600} w={360} h={780} bg="#000000">
  <Frame name="Content" flex="col" w={360}>
    <Frame name="Status bar" flex="row" h={36} w="fill" justify="between" items="center" py={0} px={24}>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>9:41</Text>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>5G</Text>
    </Frame>
    <Frame name="Header" flex="row" w="fill" justify="between" items="end" pt={12} pr={20} pb={16} pl={20}>
      <Frame name="Frame" flex="col" gap={2}>
        <Text name="Text" color="#F5F5F7" size={32} weight="bold" letterSpacing={-1.2}>Plan</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={48} justify="center" items="center" py={0} px={18} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight={600}>Can I afford?</Text>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="row" w="fill" gap={8} pr={16} pb={12} pl={16}>
      <Frame name="Frame" flex="row" h={42} items="center" py={0} px={16} bg="#F5F5F7" rounded={999}>
        <Text name="Text" color="#000000" size={13} weight={600}>Cards</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Bills</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Budgets</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Goals</Text>
      </Frame>
    </Frame>
  </Frame>
  <Frame name="Tab fade" y={680} w={360} h={100} bg="#000000" />
  <Frame name="Tab bar" x={20} y={700} flex="row" w={320} h={62} gap={4} items="center" p={6} bg="#1A1A1C" rounded={999}>
    <Frame name="Frame" flex="row" h={50} grow={1} justify="center" items="center" rounded={999}>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Today</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={50} grow={1} justify="center" items="center" rounded={999}>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Activity</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={50} grow={1} justify="center" items="center" bg="#F5F5F7" rounded={999}>
      <Text name="Text" color="#000000" size={13} weight={600}>Plan</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={50} grow={1} justify="center" items="center" rounded={999}>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Accounts</Text>
    </Frame>
  </Frame>
  <Frame name="Scrim" w={360} h={780} bg="#000000" opacity={0.62} />
  <Frame name="Sheet" y={120} flex="col" h={660} w={360} gap={22} pt={12} pr={20} pl={20} bg="#161617" rounded={32}>
    <Frame name="Frame" flex="row" w="fill" justify="center">
      <Rectangle name="Rectangle" w={36} h={5} bg="#3A3A3D" rounded={999} />
    </Frame>
    <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
      <Text name="Text" color="#C7C7CC" size={16} weight="medium">Cancel</Text>
      <Text name="Text" color="#F5F5F7" size={16} weight={600}>Can I afford?</Text>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={6}>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Price</Text>
      <Text name="Text" color="#F5F5F7" size={64} weight={600} letterSpacing={-3}>R$ 2.400</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={52} w="fill" items="center" py={0} px={16} bg="#232325" rounded={14}>
      <Text name="Text" color="#F5F5F7" size={16}>Bike</Text>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={10}>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Pay with</Text>
      <Frame name="Frame" flex="row" w="fill" gap={8}>
        <Frame name="Frame" flex="row" h={42} items="center" py={0} px={16} bg="#F5F5F7" rounded={999}>
          <Text name="Text" color="#000000" size={13} weight={600}>Nubank card</Text>
        </Frame>
        <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
          <Text name="Text" color="#F5F5F7" size={13} weight="medium">Itaú Visa</Text>
        </Frame>
        <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
          <Text name="Text" color="#F5F5F7" size={13} weight="medium">Pix</Text>
        </Frame>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={10}>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Compare</Text>
      <Frame name="Frame" flex="row" w="fill" gap={8}>
        <Frame name="Frame" flex="row" h={42} items="center" py={0} px={16} bg="#F5F5F7" rounded={999}>
          <Text name="Text" color="#000000" size={13} weight={600}>1×</Text>
        </Frame>
        <Frame name="Frame" flex="row" h={42} items="center" py={0} px={16} bg="#F5F5F7" rounded={999}>
          <Text name="Text" color="#000000" size={13} weight={600}>3×</Text>
        </Frame>
        <Frame name="Frame" flex="row" h={42} items="center" py={0} px={16} bg="#F5F5F7" rounded={999}>
          <Text name="Text" color="#000000" size={13} weight={600}>10×</Text>
        </Frame>
        <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
          <Text name="Text" color="#F5F5F7" size={13} weight="medium">12×</Text>
        </Frame>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" pt={40}>
      <Frame name="Frame" flex="row" h={56} w="fill" justify="center" items="center" bg="#F5F5F7" rounded={999}>
        <Text name="Text" color="#000000" size={16} weight={600}>Check</Text>
      </Frame>
    </Frame>
  </Frame>
</Frame>