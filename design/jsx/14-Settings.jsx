<Frame name="14 Settings" x={5200} w={360} h={780} bg="#000000">
  <Frame name="Content" flex="col" w={360}>
    <Frame name="Status bar" flex="row" h={36} w="fill" justify="between" items="center" py={0} px={24}>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>9:41</Text>
      <Text name="Text" color="#F5F5F7" size={13} weight={600}>5G</Text>
    </Frame>
    <Frame name="Frame" flex="row" w="fill" items="center" pt={12} pr={20} pl={20}>
      <Text name="Text" color="#C7C7CC" size={16} weight="medium">Today</Text>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" pt={12} pr={20} pb={16} pl={20}>
      <Text name="Text" color="#F5F5F7" size={32} weight="bold" letterSpacing={-1.2}>Settings</Text>
    </Frame>
    <Frame name="Frame" flex="col" w="fill" gap={12} py={0} px={16}>
      <Frame name="Frame" flex="col" w="fill" gap={12} p={18} bg="#161617" rounded={24}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">Account</Text>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Text name="Text" color="#C7C7CC" size={16}>Signed in as</Text>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>Luiz</Text>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Text name="Text" color="#C7C7CC" size={16}>Two-factor</Text>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>On</Text>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Text name="Text" color="#C7C7CC" size={16}>This phone</Text>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>Trusted until Mar 5</Text>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Text name="Text" color="#C7C7CC" size={16}>App lock</Text>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>Fingerprint</Text>
        </Frame>
      </Frame>
      <Frame name="Frame" flex="col" w="fill" gap={12} p={18} bg="#161617" rounded={24}>
        <Text name="Text" color="#8E8E93" size={13} weight="medium">Banks</Text>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Text name="Text" color="#C7C7CC" size={16}>Last sync</Text>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>Today, 09:27</Text>
        </Frame>
        <Rectangle name="Rectangle" w="fill" h={1} bg="#3A3A3D" />
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Text name="Text" color="#C7C7CC" size={16}>Connections</Text>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>Itaú, Nubank</Text>
        </Frame>
      </Frame>
      <Frame name="Frame" flex="col" w="fill">
        <Frame name="Frame" flex="row" h={56} w="fill" justify="center" items="center" bg="#232325" rounded={999}>
          <Text name="Text" color="#F5F5F7" size={16} weight={600}>Sync banks now</Text>
        </Frame>
      </Frame>
      <Frame name="Frame" flex="col" w="fill" gap={12} p={18} bg="#161617" rounded={24}>
        <Frame name="Frame" flex="row" w="fill" gap={12} justify="between" items="center">
          <Text name="Text" color="#C7C7CC" size={16}>Version 0.1.0</Text>
          <Frame name="Frame" flex="row" h={36} items="center" py={0} px={14} bg="#F5F5F7" rounded={999}>
            <Text name="Text" color="#000000" size={13} weight={600}>Restart to update</Text>
          </Frame>
        </Frame>
      </Frame>
      <Frame name="Frame" flex="col" w="fill" gap={4} p={18} bg="#161617" rounded={24}>
        <Text name="Text" color="#FF453A" size={16} weight={600}>Sign out</Text>
        <Text name="Text" w="fill" color="#8E8E93" size={13} weight="medium">Ends the session on this phone. Next time asks for password and code.</Text>
      </Frame>
    </Frame>
  </Frame>
</Frame>