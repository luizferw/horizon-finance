<Frame name="01 Sign in" w={360} h={780} bg="#000000">
  <Frame name="Content" flex="col" w={360}>
    <Frame name="Status bar" flex="row" h={36} w="fill" justify="between" items="center" py={0} px={24}>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>9:41</Text>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>5G</Text>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={24} pt={110} pr={24} pl={24}>
      <Frame name="Horizon mark" flex="col" h={64} w={64} gap={5} justify="end" items="center">
        <Ellipse name="Ellipse" w={17} h={17} bg="#F5F5F7" />
        <Rectangle name="Rectangle" w={64} h={8} bg="#F5F5F7" rounded={999} />
      </Frame>
      <Frame name="Frame" flex="col" w="fill" gap={8}>
        <Text name="Text" color="#F5F5F7" size={32} weight="bold" letterSpacing={-1.2}>Horizon</Text>
        <Text name="Text" w="fill" color="#C7C7CC" size={16}>Your money, as the bank sees it, with the next 30 days worked out.</Text>
      </Frame>
      <Frame name="Frame" flex="col" w="fill" gap={8}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">Email</Text>
        <Frame name="Frame" flex="row" h={52} w="fill" items="center" py={0} px={16} bg="#232325" rounded={14}>
          <Text name="Text" color="#8E8E93" size={16}>you@email.com</Text>
        </Frame>
      </Frame>
      <Frame name="Frame" flex="col" w="fill" gap={8}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">Password</Text>
        <Frame name="Frame" flex="row" h={52} w="fill" items="center" py={0} px={16} bg="#232325" rounded={14}>
          <Text name="Text" color="#F5F5F7" size={16}>••••••••••••</Text>
        </Frame>
      </Frame>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" pt={130} pr={24} pl={24}>
      <Frame name="Frame" flex="row" h={56} w="fill" justify="center" items="center" bg="#F5F5F7" rounded={999}>
        <Text name="Text" color="#000000" size={16} weight={600}>Sign in</Text>
      </Frame>
    </Frame>
  </Frame>
</Frame>