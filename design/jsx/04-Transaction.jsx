<Frame name="04 Transaction" x={1200} w={360} h={780} bg="#000000">
  <Frame name="Content" flex="col" w={360}>
    <Frame name="Status bar" flex="row" h={36} w="fill" justify="between" items="center" py={0} px={24}>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>9:41</Text>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>5G</Text>
    </Frame>
    <Frame name="Header" flex="row" w="fill" justify="between" items="end" pt={12} pr={20} pb={16} pl={20}>
      <Frame name="Frame" flex="col" gap={2}>
        <Text name="Text" color="#F5F5F7" size={32} weight="bold" letterSpacing={-1.2}>Activity</Text>
      </Frame>
      <Frame name="Frame" flex="row" w={48} h={48} justify="center" items="center" bg="#232325" rounded={999}>
        <Ellipse name="Ellipse" w={16} h={16} stroke="#C7C7CC" strokeWidth={2} />
      </Frame>
    </Frame>
    <Frame name="Frame" flex="row" w="fill" gap={8} pr={16} pb={12} pl={16}>
      <Frame name="Frame" flex="row" h={42} items="center" py={0} px={16} bg="#F5F5F7" rounded={999}>
        <Text name="Text" color="#000000" size={13} weight={600}>All</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Spending</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Income</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Cards</Text>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={22} py={0} px={20}>
      <Frame name="Frame" flex="col" w="fill" gap={14}>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Text name="Text" color="#8E8E93" size={13} weight="medium">Today</Text>
          <Text name="Text" color="#8E8E93" size={13} weight="medium">−R$ 186,40</Text>
        </Frame>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="row" grow={1} gap={12} items="center">
            <Frame name="Frame" flex="row" w={40} h={40} justify="center" items="center" bg="#FF9F0A2E" rounded={999}>
              <Ellipse name="Ellipse" w={10} h={10} bg="#FF9F0A" />
            </Frame>
            <Frame name="Frame" flex="col" grow={1} gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>iFood</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">Nubank card · Food</Text>
            </Frame>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>−R$ 64,90</Text>
            <Text name="Text" color="#8E8E93" size={12} weight="medium">Pending</Text>
          </Frame>
        </Frame>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="row" grow={1} gap={12} items="center">
            <Frame name="Frame" flex="row" w={40} h={40} justify="center" items="center" bg="#0A84FF2E" rounded={999}>
              <Ellipse name="Ellipse" w={10} h={10} bg="#0A84FF" />
            </Frame>
            <Frame name="Frame" flex="col" grow={1} gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Uber</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">Nubank card · Transport</Text>
            </Frame>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>−R$ 23,50</Text>
          </Frame>
        </Frame>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="row" grow={1} gap={12} items="center">
            <Frame name="Frame" flex="row" w={40} h={40} justify="center" items="center" bg="#30B0A02E" rounded={999}>
              <Ellipse name="Ellipse" w={10} h={10} bg="#30B0A0" />
            </Frame>
            <Frame name="Frame" flex="col" grow={1} gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Pão de Açúcar</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">Itaú · Groceries</Text>
            </Frame>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>−R$ 98,00</Text>
          </Frame>
        </Frame>
      </Frame>
      <Frame name="Frame" flex="col" w="fill" gap={14}>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Text name="Text" color="#8E8E93" size={13} weight="medium">Yesterday</Text>
          <Text name="Text" color="#8E8E93" size={13} weight="medium">−R$ 1.299,00</Text>
        </Frame>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="row" grow={1} gap={12} items="center">
            <Frame name="Frame" flex="row" w={40} h={40} justify="center" items="center" bg="#BF5AF22E" rounded={999}>
              <Ellipse name="Ellipse" w={10} h={10} bg="#BF5AF2" />
            </Frame>
            <Frame name="Frame" flex="col" grow={1} gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Steam</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">Nubank card · 3 of 3</Text>
            </Frame>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>−R$ 89,00</Text>
          </Frame>
        </Frame>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="row" grow={1} gap={12} items="center">
            <Frame name="Frame" flex="row" w={40} h={40} justify="center" items="center" bg="#FF375F2E" rounded={999}>
              <Ellipse name="Ellipse" w={10} h={10} bg="#FF375F" />
            </Frame>
            <Frame name="Frame" flex="col" grow={1} gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Drogasil</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">Itaú · Health</Text>
            </Frame>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>−R$ 42,30</Text>
          </Frame>
        </Frame>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="row" grow={1} gap={12} items="center">
            <Frame name="Frame" flex="row" w={40} h={40} justify="center" items="center" bg="#8E8E932E" rounded={999}>
              <Ellipse name="Ellipse" w={10} h={10} bg="#8E8E93" />
            </Frame>
            <Frame name="Frame" flex="col" grow={1} gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>To savings</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">Itaú → Nubank</Text>
            </Frame>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 1.000,00</Text>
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
    <Frame name="Frame" flex="row" h={50} grow={1} justify="center" items="center" bg="#F5F5F7" rounded={999}>
      <Text name="Text" color="#000000" size={13} weight={600}>Activity</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={50} grow={1} justify="center" items="center" rounded={999}>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Plan</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={50} grow={1} justify="center" items="center" rounded={999}>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Accounts</Text>
    </Frame>
  </Frame>
  <Frame name="Scrim" w={360} h={780} bg="#000000" opacity={0.62} />
  <Frame name="Sheet" y={250} flex="col" h={530} w={360} gap={20} pt={12} pr={20} pl={20} bg="#161617" rounded={32}>
    <Frame name="Frame" flex="row" w="fill" justify="center">
      <Rectangle name="Rectangle" w={36} h={5} bg="#3A3A3D" rounded={999} />
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={4}>
      <Text name="Text" color="#C7C7CC" size={16} weight={600}>iFood</Text>
      <Text name="Text" color="#F5F5F7" size={48} weight={600} letterSpacing={-2}>−R$ 64,90</Text>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Today, 12:41 · Pending at the bank</Text>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={10}>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Category</Text>
      <Frame name="Frame" flex="row" w="fill" gap={8}>
        <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#FF9F0A33" stroke="#FF9F0A" rounded={999}>
          <Ellipse name="Ellipse" w={8} h={8} bg="#FF9F0A" />
          <Text name="Text" color="#F5F5F7" size={13} weight={600}>Food</Text>
        </Frame>
        <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
          <Ellipse name="Ellipse" w={8} h={8} bg="#30B0A0" />
          <Text name="Text" color="#F5F5F7" size={13} weight="medium">Groceries</Text>
        </Frame>
        <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
          <Ellipse name="Ellipse" w={8} h={8} bg="#BF5AF2" />
          <Text name="Text" color="#F5F5F7" size={13} weight="medium">Leisure</Text>
        </Frame>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={12} p={18} bg="#232325" rounded={24}>
      <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
        <Text name="Text" color="#C7C7CC" size={16}>Account</Text>
        <Text name="Text" color="#F5F5F7" size={16} weight={600}>Nubank card</Text>
      </Frame>
      <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
      <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
        <Text name="Text" color="#C7C7CC" size={16}>Statement</Text>
        <Text name="Text" color="#F5F5F7" size={16} weight={600}>Closes Jan 3</Text>
      </Frame>
      <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
      <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
        <Text name="Text" color="#C7C7CC" size={16}>Source</Text>
        <Text name="Text" color="#F5F5F7" size={16} weight={600}>Open Finance</Text>
      </Frame>
    </Frame>
  </Frame>
</Frame>