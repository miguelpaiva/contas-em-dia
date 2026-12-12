# Como gerar um APK

Guia para gerar o APK do **Contas em Dia** com EAS Build (Expo).

## Pré-requisitos

- Conta no [Expo](https://expo.dev)
- Node.js instalado
- Projeto configurado (já tem `android.package`: `com.miguel.contasemdia` no `app.json`)

## 1. Instalar e logar

```bash
npm i -g eas-cli
eas login
```

## 2. Configurar o projeto

Na raiz do repositório:

```bash
eas build:configure
```

Isso cria o arquivo `eas.json`.

## 3. Configurar profile para APK

No `eas.json`, use um profile com `buildType: "apk"` (instalação direta / teste):

```json
{
  "build": {
    "preview": {
      "android": {
        "buildType": "apk"
      }
    },
    "production": {
      "android": {
        "buildType": "app-bundle"
      }
    }
  }
}
```

- **preview** → gera `.apk` (instalar no celular sem Play Store)
- **production** → gera `.aab` (envio à Play Store)

## 4. Gerar o APK

```bash
eas build -p android --profile preview
```

Na primeira vez, o EAS pergunta se pode criar/gerenciar a keystore — aceite.

Ao terminar, o terminal mostra um link para baixar o `.apk`.

## Play Store

Para publicar na Google Play, use o profile de produção (AAB):

```bash
eas build -p android --profile production
```

## Observações

- O build roda na nuvem do Expo; não precisa instalar Android Studio só para gerar o APK.
- Build local com Android Studio também é possível, mas é mais trabalhoso.
- Mantenha o `version` no `app.json` atualizado a cada release.
