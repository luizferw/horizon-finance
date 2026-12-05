<Frame name="15 Two-factor" x={5600} w={360} h={780} bg="#000000">
  <Frame name="Content" flex="col" w={360}>
    <Frame name="Status bar" flex="row" h={36} w="fill" justify="between" items="center" py={0} px={24}>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>9:41</Text>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>5G</Text>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={24} pt={110} pr={24} pl={24}>
      <Frame name="Horizon mark" flex="col" h={40} w={40} gap={3} justify="end" items="center">
        <Ellipse name="Ellipse" w={10} h={10} bg="#F5F5F7" />
        <Rectangle name="Rectangle" w={40} h={5} bg="#F5F5F7" rounded={999} />
      </Frame>
      <Frame name="Frame" flex="col" w="fill" gap={8}>
        <Text name="Text" color="#F5F5F7" size={32} weight="bold" letterSpacing={-1.2}>Enter code</Text>
        <Text name="Text" w="fill" color="#C7C7CC" size={16}>Open your authenticator app and type the 6-digit code for Horizon.</Text>
      </Frame>
      <Frame name="Frame" flex="row" w="fill" justify="between">
        <Frame name="Frame" flex="row" w={44} h={56} justify="center" items="center" bg="#232325" rounded={14}>
          <Text name="Text" color="#F5F5F7" size={22} weight={600}>4</Text>
        </Frame>
        <Frame name="Frame" flex="row" w={44} h={56} justify="center" items="center" bg="#232325" rounded={14}>
          <Text name="Text" color="#F5F5F7" size={22} weight={600}>8</Text>
        </Frame>
        <Frame name="Frame" flex="row" w={44} h={56} justify="center" items="center" bg="#232325" rounded={14}>
          <Text name="Text" color="#F5F5F7" size={22} weight={600}>1</Text>
        </Frame>
        <Frame name="Frame" flex="row" w={44} h={56} justify="center" items="center" bg="#232325" stroke="#F5F5F7" rounded={14}>
          <Text name="Text" color="#F5F5F7" size={22} weight={600} />
        </Frame>
        <Frame name="Frame" flex="row" w={44} h={56} justify="center" items="center" bg="#232325" rounded={14}>
          <Text name="Text" color="#F5F5F7" size={22} weight={600} />
        </Frame>
        <Frame name="Frame" flex="row" w={44} h={56} justify="center" items="center" bg="#232325" rounded={14}>
          <Text name="Text" color="#F5F5F7" size={22} weight={600} />
        </Frame>
      </Frame>
      <Frame name="Frame" flex="row" w="fill" gap={12} items="center">
        <Frame name="Frame" flex="row" w={24} h={24} justify="center" items="center" bg="#F5F5F7" rounded={7}>
          <Text name="Text" color="#000000" size={13} weight="bold">✓</Text>
        </Frame>
        <Text name="Text" color="#C7C7CC" size={16}>Trust this phone for 90 days</Text>
      </Frame>
      <Text name="Text" color="#8E8E93" size={13} weight="medium">Lost your phone? Use a backup code.</Text>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" pt={150} pr={24} pl={24}>
      <Frame name="Frame" flex="row" h={56} w="fill" justify="center" items="center" bg="#F5F5F7" rounded={999}>
        <Text name="Text" color="#000000" size={16} weight={600}>Verify</Text>
      </Frame>
    </Frame>
  </Frame>
</Frame>