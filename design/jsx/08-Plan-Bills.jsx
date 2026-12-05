<Frame name="08 Plan · Bills" x={2800} w={360} h={780} bg="#000000">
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
      <Frame name="Frame" flex="row" h={42} items="center" py={0} px={16} bg="#F5F5F7" rounded={999}>
        <Text name="Text" color="#000000" size={13} weight={600}>Bills</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Budgets</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Goals</Text>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={12} py={0} px={16}>
      <Frame name="Card" flex="col" w="fill" gap={12} p={18} bg="#161617" rounded={24}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">Due this month</Text>
        <Text name="Text" color="#F5F5F7" size={48} weight={600} letterSpacing={-2}>R$ 5.214</Text>
        <Text name="Text" w="fill" color="#C7C7CC" size={16}>R$ 2.519 still to pay. Everything due before payday is covered.</Text>
      </Frame>
      <Frame name="Card" flex="col" w="fill" gap={14} p={18} bg="#161617" rounded={24}>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="col" gap={2}>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Condo fee</Text>
            <Text name="Text" color="#F5F5F7" size={13} weight="medium">2 days late · Dec 3</Text>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 780,00</Text>
          </Frame>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="col" gap={2}>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Rent</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Due Wed, Dec 10</Text>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 2.400,00</Text>
          </Frame>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="col" gap={2}>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Internet</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Due Mon, Dec 15</Text>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 119,90</Text>
          </Frame>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="col" gap={2}>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Electricity</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Paid Dec 2 · Itaú</Text>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 214,33</Text>
            <Text name="Text" color="#8E8E93" size={12} weight="medium">Paid</Text>
          </Frame>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="col" gap={2}>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Gym</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Paid Dec 1 · Nubank card</Text>
          </Frame>
          <Frame name="Frame" flex="col" gap={2} items="end">
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 129,90</Text>
            <Text name="Text" color="#8E8E93" size={12} weight="medium">Paid</Text>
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