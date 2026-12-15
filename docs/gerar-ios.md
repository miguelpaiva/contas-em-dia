# Como gerar o instalador iOS (.ipa)

Guia para gerar o app **Contas em Dia** para iPhone/iPad com EAS Build (Expo).

## Diferença importante vs Android

- No Android, o `preview` gera um **APK** que você instala direto.
- No iOS, o arquivo é um **`.ipa`**, e a Apple exige assinatura com conta de desenvolvedor.
- **Não precisa de Mac** para o build na nuvem do EAS — mas precisa da conta Apple.

## Pré-requisitos

1. Conta no [Expo](https://expo.dev) (já usa no Android)
2. **Apple Developer Program** ([developer.apple.com](https://developer.apple.com)) — pago (~US$ 99/ano)
3. `bundleIdentifier` no `app.json`: `com.miguel.contasemdia`
4. `eas-cli` logado: `eas login`

Sem a conta Developer paga, não dá para instalar em iPhone real (só simulador no Mac).

## Profiles no `eas.json`

| Profile | Uso no iOS | Precisa Apple? |
|---|---|---|
| `ios_simulator` | Build para **simulador** (Mac) | Não |
| `preview` | `.ipa` para iPhone (teste interno) | **Sim** |
| `production` | App Store / TestFlight | **Sim** |

## Sem conta Apple: só simulador

Não existe IPA instalável em iPhone real sem assinatura da Apple. Sem login Developer, o máximo é build de simulador:

```bash
eas build -p ios --profile ios_simulator
```

Isso **não pede** Apple ID. O arquivo roda só no Simulator de um Mac — não instala no iPhone físico.

## 1. Gerar IPA de teste no iPhone (preview) — exige Apple

```bash
eas build -p ios --profile preview
```

Na primeira vez o EAS pede login na Apple e cria certificados/provisioning — equivalente à keystore do Android. **Sem esse login o build de iPhone não sobe.**

Ao terminar, aparece um link no [expo.dev](https://expo.dev) para instalar/baixar.

### Instalação no iPhone

- Abra o link do build no **Safari do iPhone**
- Siga “Install” / instalar o perfil
- Em **Ajustes → Geral → Gerenciamento de VPN e Dispositivo**, confie no certificado do desenvolvedor se o iOS pedir

Em builds **ad hoc / internal**, o aparelho às vezes precisa ter o **UDID registrado** na conta Apple. O EAS costuma orientar isso no fluxo; se falhar a instalação, registre o dispositivo e gere de novo.

## 2. TestFlight / App Store (production)

Melhor caminho para testar com várias pessoas:

```bash
# 1) Build de produção
eas build -p ios --profile production

# 2) Enviar para a App Store Connect (TestFlight)
eas submit -p ios --profile production
```

Depois, no [App Store Connect](https://appstoreconnect.apple.com), o build aparece em **TestFlight** para convidar testadores (e-mail), sem precisar registrar UDID manualmente.

## Comandos úteis

```bash
# Só iOS preview
eas build -p ios --profile preview

# Android + iOS no mesmo profile
eas build -p all --profile preview

# Ver status / baixar
eas build:list
```

## Observações

- O build iOS na nuvem demora mais que o Android (em geral 15–30+ min).
- `autoIncrement` no `production` sobe o build number automaticamente (EAS remote).
- Para publicar na App Store de verdade: ícones, screenshots, privacidade, etc., além do `.ipa`.
- Alternativa sem conta paga: rodar no **simulador iOS** num Mac (`npx expo run:ios`) — não gera instalador para iPhone físico.
