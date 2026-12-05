<Frame name="06 Plan · Budgets" x={2000} w={360} h={780} bg="#000000">
  <Frame name="Content" flex="col" w={360}>
    <Frame name="Status bar" flex="row" h={36} w="fill" justify="between" items="center" py={0} px={24}>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>9:41</Text>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>5G</Text>
    </Frame>
    <Frame name="Header" flex="row" w="fill" justify="between" items="end" pt={12} pr={20} pb={16} pl={20}>
      <Frame name="Frame" flex="col" gap={2}>
        <Text name="Text" color="#F5F5F7" size={32} weight="bold" letterSpacing={-1.2}>Plan</Text>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="row" w="fill" gap={8} pr={16} pb={12} pl={16}>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Cards</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Bills</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} items="center" py={0} px={16} bg="#F5F5F7" rounded={999}>
        <Text name="Text" color="#000000" size={13} weight={600}>Budgets</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Goals</Text>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={12} py={0} px={16}>
      <Frame name="Month" flex="col" w="fill" gap={12} p={18} bg="#161617" rounded={24}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">December · day 5 of 31</Text>
        <Text name="Text" color="#F5F5F7" size={48} weight={600} letterSpacing={-2}>R$ 2.310</Text>
        <Text name="Text" w="fill" color="#C7C7CC" size={16}>spent of R$ 6.500 budgeted. On pace for R$ 6.120.</Text>
      </Frame>
      <Frame name="Budgets" flex="col" w="fill" gap={16} p={18} bg="#161617" rounded={24}>
        <Frame name="Frame" flex="col" w="fill" gap={8}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Frame name="Frame" flex="row" gap={10} items="center">
              <Ellipse name="Ellipse" w={10} h={10} bg="#FF9F0A" />
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Food</Text>
            </Frame>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 742</Text>
          </Frame>
          <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
            <Rectangle name="Rectangle" w={239} h={6} bg="#FF9F0A" rounded={4} />
          </Frame>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">of R$ 900</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Ends over by R$ 310</Text>
          </Frame>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="col" w="fill" gap={8}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Frame name="Frame" flex="row" gap={10} items="center">
              <Ellipse name="Ellipse" w={10} h={10} bg="#30B0A0" />
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Groceries</Text>
            </Frame>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 640</Text>
          </Frame>
          <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
            <Rectangle name="Rectangle" w={126} h={6} bg="#30B0A0" rounded={4} />
          </Frame>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">of R$ 1.500</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">On pace</Text>
          </Frame>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="col" w="fill" gap={8}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Frame name="Frame" flex="row" gap={10} items="center">
              <Ellipse name="Ellipse" w={10} h={10} bg="#0A84FF" />
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Transport</Text>
            </Frame>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 214</Text>
          </Frame>
          <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
            <Rectangle name="Rectangle" w={105} h={6} bg="#0A84FF" rounded={4} />
          </Frame>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">of R$ 600</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">On pace</Text>
          </Frame>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="col" w="fill" gap={8}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Frame name="Frame" flex="row" gap={10} items="center">
              <Ellipse name="Ellipse" w={10} h={10} bg="#BF5AF2" />
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Leisure</Text>
            </Frame>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 520</Text>
          </Frame>
          <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
            <Rectangle name="Rectangle" w={292} h={6} bg="#BF5AF2" rounded={4} />
          </Frame>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">of R$ 400</Text>
            <Text name="Text" color="#F5F5F7" size={13} weight="medium">R$ 120 over</Text>
          </Frame>
        </Frame>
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