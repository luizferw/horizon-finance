<Frame name="D3 Plan · desktop" y={3000} flex="row" w={1440} h={900} bg="#000000">
  <Frame name="Sidebar" flex="col" w={240} h="fill" gap={6} py={28} px={16}>
    <Frame name="Frame" flex="row" gap={12} items="center" pr={12} pb={24} pl={12}>
      <Frame name="Frame" flex="col" h={28} w={28} gap={2} justify="end" items="center">
        <Ellipse name="Ellipse" w={8} h={8} bg="#F5F5F7" />
        <Rectangle name="Rectangle" w={28} h={4} bg="#F5F5F7" rounded={999} />
      </Frame>
      <Text name="Text" color="#F5F5F7" size={18} weight="bold" letterSpacing={-0.4}>Horizon</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={48} w="fill" items="center" py={0} px={18} rounded={999}>
      <Text name="Text" color="#8E8E93" size={16} weight="medium">Today</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={48} w="fill" items="center" py={0} px={18} rounded={999}>
      <Text name="Text" color="#8E8E93" size={16} weight="medium">Activity</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={48} w="fill" items="center" py={0} px={18} bg="#F5F5F7" rounded={999}>
      <Text name="Text" color="#000000" size={16} weight={600}>Plan</Text>
    </Frame>
    <Frame name="Frame" flex="row" h={48} w="fill" items="center" py={0} px={18} rounded={999}>
      <Text name="Text" color="#8E8E93" size={16} weight="medium">Accounts</Text>
    </Frame>
    <Frame name="Frame" w="fill" h={516} grow={1} />
    <Frame name="Frame" flex="row" h={48} w="fill" items="center" py={0} px={18} rounded={999}>
      <Text name="Text" color="#8E8E93" size={16} weight="medium">Settings</Text>
    </Frame>
  </Frame>
  <Frame name="Main" flex="col" grow={1} h="fill" gap={20} pt={40} pr={40} pl={16}>
    <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="end">
      <Frame name="Frame" flex="col" gap={2}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">December</Text>
        <Text name="Text" color="#F5F5F7" size={32} weight="bold" letterSpacing={-1.2}>Plan</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={48} items="center" py={0} px={20} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight={600}>Can I afford?</Text>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="row" w="fill" gap={16}>
      <Frame name="Frame" flex="col" grow={1} gap={16}>
        <Frame name="Frame" flex="col" w="fill" gap={12} p={24} bg="#161617" rounded={24}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Cards</Text>
            <Text name="Text" color="#C7C7CC" size={13} weight="medium">All cards</Text>
          </Frame>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Frame name="Frame" flex="col" gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Nubank</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">Open · closes Jan 3 · R$ 3.482,17 due Dec 10</Text>
            </Frame>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 2.118,40</Text>
          </Frame>
          <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
            <Rectangle name="Rectangle" w={109} h={6} bg="#F5F5F7" rounded={4} />
          </Frame>
          <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Frame name="Frame" flex="col" gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Itaú Visa</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">Paid · next closes Dec 22</Text>
            </Frame>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 412,90</Text>
          </Frame>
          <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
            <Rectangle name="Rectangle" w={34} h={6} bg="#F5F5F7" rounded={4} />
          </Frame>
        </Frame>
        <Frame name="Frame" flex="col" w="fill" gap={12} p={24} bg="#161617" rounded={24}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Bills</Text>
            <Text name="Text" color="#C7C7CC" size={13} weight="medium">R$ 2.519 still to pay</Text>
          </Frame>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Frame name="Frame" flex="col" gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Condo fee</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">2 days late · Dec 3</Text>
            </Frame>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 780,00</Text>
          </Frame>
          <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Frame name="Frame" flex="col" gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Rent</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">Due Wed, Dec 10</Text>
            </Frame>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 2.400,00</Text>
          </Frame>
          <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Frame name="Frame" flex="col" gap={2}>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>Internet</Text>
              <Text name="Text" color="#8E8E93" size={13} weight="medium">Due Mon, Dec 15</Text>
            </Frame>
            <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 119,90</Text>
          </Frame>
        </Frame>
      </Frame>
      <Frame name="Frame" flex="col" grow={1} gap={16}>
        <Frame name="Frame" flex="col" w="fill" gap={16} p={24} bg="#161617" rounded={24}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Budgets</Text>
            <Text name="Text" color="#C7C7CC" size={13} weight="medium">R$ 2.310 of R$ 6.500</Text>
          </Frame>
          <Frame name="Frame" flex="col" w="fill" gap={6}>
            <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
              <Frame name="Frame" flex="row" gap={10} items="center">
                <Ellipse name="Ellipse" w={10} h={10} bg="#BF5AF2" />
                <Text name="Text" color="#F5F5F7" size={16} weight={600}>Leisure</Text>
              </Frame>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 520 of 400</Text>
            </Frame>
            <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
              <Rectangle name="Rectangle" w={420} h={6} bg="#BF5AF2" rounded={4} />
            </Frame>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">R$ 120 over</Text>
          </Frame>
          <Frame name="Frame" flex="col" w="fill" gap={6}>
            <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
              <Frame name="Frame" flex="row" gap={10} items="center">
                <Ellipse name="Ellipse" w={10} h={10} bg="#FF9F0A" />
                <Text name="Text" color="#F5F5F7" size={16} weight={600}>Food</Text>
              </Frame>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 742 of 900</Text>
            </Frame>
            <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
              <Rectangle name="Rectangle" w={344} h={6} bg="#FF9F0A" rounded={4} />
            </Frame>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Ends over by R$ 310</Text>
          </Frame>
          <Frame name="Frame" flex="col" w="fill" gap={6}>
            <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
              <Frame name="Frame" flex="row" gap={10} items="center">
                <Ellipse name="Ellipse" w={10} h={10} bg="#30B0A0" />
                <Text name="Text" color="#F5F5F7" size={16} weight={600}>Groceries</Text>
              </Frame>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 640 of 1.500</Text>
            </Frame>
            <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
              <Rectangle name="Rectangle" w={181} h={6} bg="#30B0A0" rounded={4} />
            </Frame>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">On pace</Text>
          </Frame>
        </Frame>
        <Frame name="Frame" flex="col" w="fill" gap={16} p={24} bg="#161617" rounded={24}>
          <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
            <Text name="Text" color="#8E8E93" size={13} weight="medium">Goals</Text>
            <Text name="Text" color="#C7C7CC" size={13} weight="medium">3 goals</Text>
          </Frame>
          <Frame name="Frame" flex="col" w="fill" gap={6}>
            <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
              <Frame name="Frame" flex="row" gap={10} items="center">
                <Ellipse name="Ellipse" w={10} h={10} bg="#F5F5F7" />
                <Text name="Text" color="#F5F5F7" size={16} weight={600}>Emergency fund</Text>
              </Frame>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 46.350</Text>
            </Frame>
            <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
              <Rectangle name="Rectangle" w={323} h={6} bg="#F5F5F7" rounded={4} />
            </Frame>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">of R$ 60.000 · on pace for Aug 2027</Text>
          </Frame>
          <Frame name="Frame" flex="col" w="fill" gap={6}>
            <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
              <Frame name="Frame" flex="row" gap={10} items="center">
                <Ellipse name="Ellipse" w={10} h={10} bg="#F5F5F7" />
                <Text name="Text" color="#F5F5F7" size={16} weight={600}>Japan trip</Text>
              </Frame>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 6.200</Text>
            </Frame>
            <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
              <Rectangle name="Rectangle" w={143} h={6} bg="#F5F5F7" rounded={4} />
            </Frame>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">of R$ 18.000 · R$ 1.200/mo for Oct</Text>
          </Frame>
          <Frame name="Frame" flex="col" w="fill" gap={6}>
            <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
              <Frame name="Frame" flex="row" gap={10} items="center">
                <Ellipse name="Ellipse" w={10} h={10} bg="#F5F5F7" />
                <Text name="Text" color="#F5F5F7" size={16} weight={600}>New laptop</Text>
              </Frame>
              <Text name="Text" color="#F5F5F7" size={16} weight={600}>R$ 2.100</Text>
            </Frame>
            <Frame name="Frame" flex="row" h={6} w="fill" bg="#2C2C2E" rounded={4}>
              <Rectangle name="Rectangle" w={97} h={6} bg="#F5F5F7" rounded={4} />
            </Frame>
            <Text name="Text" color="#8E8E93" size={13} weight="medium">of R$ 9.000 · behind by R$ 900</Text>
          </Frame>
        </Frame>
      </Frame>
    </Frame>
  </Frame>
</Frame>