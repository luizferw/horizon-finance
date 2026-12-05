<Frame name="09 Plan · Goals" x={3200} w={360} h={780} bg="#000000">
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
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Cards</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Bills</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Budgets</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} items="center" py={0} px={16} bg="#F5F5F7" rounded={999}>
        <Text name="Text" color="#000000" size={13} weight={600}>Goals</Text>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={12} py={0} px={16}>
      <Frame name="Card" flex="col" w="fill" gap={16} p={18} bg="#161617" rounded={24}>
        <Frame name="Frame" flex="col" w="fill" gap={8}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Emergency fund</Text>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 46.350</Text>
          </Frame>
          <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
            <Rectangle name="Rectangle" w={225} h={6} bg="#F5F5F7" rounded={4} />
          </Frame>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">of R$ 60.000 · 77%</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">On pace for Aug 2027</Text>
          </Frame>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="col" w="fill" gap={8}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Japan trip</Text>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 6.200</Text>
          </Frame>
          <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
            <Rectangle name="Rectangle" w={99} h={6} bg="#F5F5F7" rounded={4} />
          </Frame>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">of R$ 18.000 · 34%</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">R$ 1.200/mo for Oct</Text>
          </Frame>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="col" w="fill" gap={8}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>New laptop</Text>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 2.100</Text>
          </Frame>
          <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
            <Rectangle name="Rectangle" w={67} h={6} bg="#F5F5F7" rounded={4} />
          </Frame>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">of R$ 9.000 · 23%</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Behind by R$ 900</Text>
          </Frame>
        </Frame>
      </Frame>
      <Frame name="Card" flex="col" w="fill" gap={12} p={18} bg="#161617" rounded={24}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">Reserves</Text>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Text name="Text" color="#C7C7CC" size={16}>Nubank savings</Text>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 46.350</Text>
        </Frame>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">Kept out of safe to spend.</Text>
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
</Frame>