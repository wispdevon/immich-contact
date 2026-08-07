# Privacy Policy

Last updated: July 17, 2026

This Privacy Policy explains how Immich Contact Sheet handles information when you use the application and related services (collectively, the "Service"). Because this is self-hosted software, the person or organization operating a deployment is responsible for that deployment's practices.

## 1. Information We Process

- Immich Data: Album names, dates, identifiers, asset counts, asset identifiers, and image thumbnails requested from the configured Immich server.
- Configuration Data: The Immich server URL, API key, server port, and generation limits configured by the operator or entered by a visitor.
- Profile Data: For visitor profiles, the Immich user's identifier, display name, email address, avatar color, profile image, server URL, encrypted credentials, and optional passkey credential identifier.
- Generation Settings: Selected album, layout, color mode, background, image format, output width, and spacing.
- Operational Data: Request identifiers, paths, response status, duration, album identifiers, asset counts, output dimensions and size, and error details used for troubleshooting.

Immich Contact Sheet does not provide hosted accounts, advertising profiles, or payment features. When visitor profiles are enabled, it processes the name, email address, and profile image returned by that visitor's Immich server solely to identify the saved connection.

## 2. How We Use Information

- Connect to the Immich server selected by the operator.
- List and sort albums and display album cover thumbnails.
- Retrieve image thumbnails and compose requested contact sheets.
- Preview and download generated images.
- Monitor reliability, troubleshoot failures, prevent abuse, and secure the Service.
- Comply with applicable legal obligations.

## 3. Generated Images and Retention

Contact sheets are generated in server memory and returned directly to the browser. The application does not save generated contact sheets to disk or a database. The browser keeps a temporary object URL for the current preview until it is replaced or the page is closed.

Immich and infrastructure providers may retain source photos, thumbnails, caches, request logs, or downloaded files according to their own configuration and policies. Files downloaded by a user remain on that user's device until removed by the user.

## 4. Cookies and Tracking

Immich Contact Sheet does not set application cookies and does not include advertising trackers, retargeting pixels, cross-site tracking, or marketing profile tools. Temporary image previews are limited to the active page session. Saved connection profiles use browser IndexedDB and may request persistent-storage treatment from the browser.

An operator, reverse proxy, hosting provider, or modified deployment may add separate cookies, analytics, or monitoring and should disclose those practices independently.

## 5. Analytics and Service Providers

The open source project does not include analytics by default. A deployment may rely on hosting, reverse proxy, logging, security, network, and Immich services to operate and protect the Service. Those providers may process operational information on behalf of the deployment operator.

If an operator enables analytics or monitoring, it should be limited to reliability, aggregate usage, abuse prevention, and service performance rather than advertising, retargeting, cross-site tracking, or behavioral profiling.

## 6. Information Sharing

The application sends authenticated requests only to the Immich URL configured by the operator. It does not sell personal information or send image content to advertising networks.

Operators may disclose information to service providers that help host, secure, or maintain a deployment; to comply with law or legal process; to protect rights, property, or safety; or as part of a business transfer. Those practices are controlled by the operator, not the upstream open source project.

## 7. Data Security

Operator-configured Immich API keys are kept on the server. Visitor-provided API keys are encrypted at rest in browser IndexedDB using AES-GCM and are sent to the application server only when it proxies an authenticated request to the selected Immich server. Device-protected profiles use a non-extractable browser key. PRF-capable passkeys derive the encryption key from WebAuthn PRF output. If a passkey provider does not return PRF output, the passkey provides user verification while the non-extractable browser key continues to encrypt the profile. The passkey itself does not store the API key.

Profile names, email addresses, server URLs, and profile images are stored unencrypted in IndexedDB so the profile picker can display them before unlock. Public deployments should require HTTPS and keep private-network connections disabled. API keys are excluded from application logs.

No transmission, storage, or processing method is completely secure. Anyone operating the Service is responsible for securing the host, container runtime, reverse proxy, Immich deployment, backups, and logs.

## 8. Your Choices and Rights

Depending on applicable law and the deployment, you may have rights to access, correct, delete, restrict, or obtain a copy of information associated with you. Contact the operator of the deployment you use. The upstream project does not have access to independently operated instances.

You can delete an individual saved profile from the profile picker, clear the site's browser data to remove all local profiles and keys, remove a generated download from your device, close the page to release its temporary preview, and ask the operator to review or delete applicable operational logs.

## 9. Children's Privacy

The Service is not directed to children under 13, or the equivalent minimum age defined by local law. Operators should take appropriate steps if they learn that personal information from a child has been processed without required consent.

## 10. International Transfers

Information may be processed in countries where the operator, Immich server, or infrastructure providers are located. The deployment operator is responsible for any safeguards required for international transfers.

## 11. Changes to this Policy

This Privacy Policy may be updated as the project changes. Material changes should be communicated by deployment operators where appropriate. The revision date above identifies the latest version included with this repository.

## 12. Contact

Questions about a particular deployment should be directed to its operator. Questions about the upstream project may be submitted through the repository's GitHub issue tracker or the support channel listed on the [Devon Labs website](https://devonlabs.space).
