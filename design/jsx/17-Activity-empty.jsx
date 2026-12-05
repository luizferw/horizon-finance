<Frame name="17 Activity · empty" x={6400} w={360} h={780} bg="#000000">
  <Frame name="Content" flex="col" w={360}>
    <Frame name="Status bar" flex="row" h={36} w="fill" justify="between" items="center" py={0} px={24}>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>9:41</Text>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>5G</Text>
    </Frame>
    <Frame name="Header" flex="row" w="fill" justify="between" items="end" pt={12} pr={20} pb={16} pl={20}>
      <Frame name="Frame" flex="col" gap={2}>
        <Text name="Text" color="#F5F5F7" size={32} weight="bold" letterSpacing={-1.2}>Activity</Text>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="row" w="fill" gap={8} pr={16} pb={12} pl={16}>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">All</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Spending</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} items="center" py={0} px={16} bg="#F5F5F7" rounded={999}>
        <Text name="Text" color="#000000" size={13} weight={600}>Income</Text>
      </Frame>
      <Frame name="Frame" flex="row" h={42} gap={8} items="center" py={0} px={16} bg="#232325" rounded={999}>
        <Text name="Text" color="#F5F5F7" size={13} weight="medium">Cards</Text>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={12} items="center" pt={160} pr={40} pl={40}>
      <Frame name="Horizon mark" flex="col" h={40} w={40} gap={3} justify="end" items="center">
        <Ellipse name="Ellipse" w={10} h={10} bg="#F5F5F7" />
        <Rectangle name="Rectangle" w={40} h={5} bg="#F5F5F7" rounded={999} />
      </Frame>
      <Text name="Text" color="#F5F5F7" size={22} weight={600} textAlign="center" letterSpacing={-0.6}>No income yet this month</Text>
      <Text name="Text" w="fill" color="#C7C7CC" size={16} textAlign="center">Salary is expected Fri, Dec 12. It shows here as soon as the bank reports it.</Text>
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
</Frame>