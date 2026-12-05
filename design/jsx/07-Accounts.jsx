<Frame name="07 Accounts" x={2400} w={360} h={780} bg="#000000">
  <Frame name="Content" flex="col" w={360}>
    <Frame name="Status bar" flex="row" h={36} w="fill" justify="between" items="center" py={0} px={24}>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>9:41</Text>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>5G</Text>
    </Frame>
    <Frame name="Header" flex="row" w="fill" justify="between" items="end" pt={12} pr={20} pb={16} pl={20}>
      <Frame name="Frame" flex="col" gap={2}>
        <Text name="Text" color="#F5F5F7" size={32} weight="bold" letterSpacing={-1.2}>Accounts</Text>
      </Frame>
      <Frame name="Frame" flex="row" w={48} h={48} justify="center" items="center" bg="#232325" rounded={999}>
        <Ellipse name="Ellipse" w={16} h={16} stroke="#C7C7CC" strokeWidth={2} />
      </Frame>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={12} py={0} px={16}>
      <Frame name="Net worth" flex="col" w="fill" gap={12} p={18} bg="#161617" rounded={24}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">Net worth</Text>
        <Text name="Text" color="#F5F5F7" size={48} weight={600} letterSpacing={-2}>R$ 48.906</Text>
        <Text name="Text" color="#C7C7CC" size={16}>+R$ 1.820 since November</Text>
      </Frame>
      <Frame name="Cash" flex="col" w="fill" gap={12} p={18} bg="#161617" rounded={24}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">Cash</Text>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="col" gap={2}>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Itaú checking</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Synced 14 min ago</Text>
          </Frame>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 4.212,55</Text>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="col" gap={2}>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Nubank account</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Synced 14 min ago</Text>
          </Frame>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 860,10</Text>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="col" gap={2}>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Nubank savings</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Reserve · emergency</Text>
          </Frame>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 46.350,00</Text>
        </Frame>
      </Frame>
      <Frame name="Cards" flex="col" w="fill" gap={12} p={18} bg="#161617" rounded={24}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">Cards</Text>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="col" gap={2}>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Nubank card</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Open statement</Text>
          </Frame>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>−R$ 2.118,40</Text>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Frame name="Frame" flex="col" gap={2}>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>Itaú Visa</Text>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Open statement</Text>
          </Frame>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>−R$ 412,90</Text>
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
    <Frame name="Frame" flex="row" h={50} grow={1} justify="center" items="center" rounded={999}>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Plan</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={50} grow={1} justify="center" items="center" bg="#F5F5F7" rounded={999}>
      <Text name="Text" color="#000000" size={13} weight={600}>Accounts</Text>
    </Frame>
  </Frame>
</Frame>