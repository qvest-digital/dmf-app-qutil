# Changelog

## [1.0.0-rc.79](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.78...v1.0.0-rc.79) (2026-12-30)


### Bug Fixes

* **aggregator:** encode previews of NTSC rates at 29.97 and 30 ([#295](https://github.com/qvest-digital/dmf-app-qutil/issues/295)) ([754a88a](https://github.com/qvest-digital/dmf-app-qutil/commit/754a88afb72ef387814674246f182b26ad9be869))


### Miscellaneous

* **deps-dev:** bump domutils from 4.0.2 to 4.1.2 in /ui ([#293](https://github.com/qvest-digital/dmf-app-qutil/issues/293)) ([ece626b](https://github.com/qvest-digital/dmf-app-qutil/commit/ece626b803c18ce28e313b42d3797968e3fdb6de))

## [1.0.0-rc.78](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.77...v1.0.0-rc.78) (2026-12-21)


### Features

* **ui:** name the group, domain and flow ids on the A/V tile ([#291](https://github.com/qvest-digital/dmf-app-qutil/issues/291)) ([033cbc2](https://github.com/qvest-digital/dmf-app-qutil/commit/033cbc204f0f49d683860d64089fb7595ebfa0a9))

## [1.0.0-rc.77](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.76...v1.0.0-rc.77) (2026-12-21)


### Features

* **ui:** lay out the A/V preview as a monitoring tile ([#289](https://github.com/qvest-digital/dmf-app-qutil/issues/289)) ([09053bb](https://github.com/qvest-digital/dmf-app-qutil/commit/09053bbf7938c824278c6139c0a3feea7ad549bc))


### Bug Fixes

* **ui:** rebuild caddy with Go 1.27.5 and fixed modules ([#290](https://github.com/qvest-digital/dmf-app-qutil/issues/290)) ([0b428eb](https://github.com/qvest-digital/dmf-app-qutil/commit/0b428ebc3f48b7f7fc29cee4f357de7ea343d62d))


### Continuous Integration

* **ui:** accept the caddy klauspost/compress finding until a fix ([#287](https://github.com/qvest-digital/dmf-app-qutil/issues/287)) ([ebd2e44](https://github.com/qvest-digital/dmf-app-qutil/commit/ebd2e44d86e1e61ad111de29ef33776e2ae347d3))


### Miscellaneous

* **deps-dev:** bump css-what from 8.0.0 to 8.1.0 in /ui ([#286](https://github.com/qvest-digital/dmf-app-qutil/issues/286)) ([4f9e50d](https://github.com/qvest-digital/dmf-app-qutil/commit/4f9e50d2650e06031ff8af7bb99d3cd3fedd804c))

## [1.0.0-rc.76](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.75...v1.0.0-rc.76) (2026-12-09)


### Features

* **aggregator:** pass the grain cursor on to the ANC reader ([#283](https://github.com/qvest-digital/dmf-app-qutil/issues/283)) ([bf8fd75](https://github.com/qvest-digital/dmf-app-qutil/commit/bf8fd7534ff5d5e64022c9439c8ac9bd454f8e48))
* **ui:** count the ANC timecode frame by frame ([#280](https://github.com/qvest-digital/dmf-app-qutil/issues/280)) ([bd1ee2f](https://github.com/qvest-digital/dmf-app-qutil/commit/bd1ee2fb40a64b0171057675578ea5915f3690ae))
* **ui:** decode the fields of SCTE-104 operations in ANC packets ([#273](https://github.com/qvest-digital/dmf-app-qutil/issues/273)) ([c28798f](https://github.com/qvest-digital/dmf-app-qutil/commit/c28798ffa16573077a18ca2a6e2ead19db3c2722))
* **ui:** pause the ANC preview to read its grains ([#279](https://github.com/qvest-digital/dmf-app-qutil/issues/279)) ([505de20](https://github.com/qvest-digital/dmf-app-qutil/commit/505de2016194f61e7b91beb0db41cf621a4ca0a0))
* **ui:** show ANC packets per grain ([#278](https://github.com/qvest-digital/dmf-app-qutil/issues/278)) ([d9f273d](https://github.com/qvest-digital/dmf-app-qutil/commit/d9f273d258971c4081a54e3d5518da4b089e7fef))
* **ui:** show the newest ANC grain unless asked for all ([#281](https://github.com/qvest-digital/dmf-app-qutil/issues/281)) ([8961c7c](https://github.com/qvest-digital/dmf-app-qutil/commit/8961c7c3de0789ca0ec5ae359e03da7a7cfca610))


### Bug Fixes

* **ui:** center the connect spinner in the whole audio preview ([#282](https://github.com/qvest-digital/dmf-app-qutil/issues/282)) ([eeff733](https://github.com/qvest-digital/dmf-app-qutil/commit/eeff733c37c361c83a86a06c36c82c119182f2e9))
* **ui:** clear a stuck grain read failure once a poll succeeds ([#277](https://github.com/qvest-digital/dmf-app-qutil/issues/277)) ([096c468](https://github.com/qvest-digital/dmf-app-qutil/commit/096c46870b4c3f48b14a07a48cf1219309c107bc))

## [1.0.0-rc.75](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.74...v1.0.0-rc.75) (2026-12-09)


### Bug Fixes

* **ui:** ship third-party license notices in the image ([#276](https://github.com/qvest-digital/dmf-app-qutil/issues/276)) ([f750c11](https://github.com/qvest-digital/dmf-app-qutil/commit/f750c11e1ed69f10ef5ca8a227dbf45553384dd4))


### Continuous Integration

* release with the DMF Access app token ([#274](https://github.com/qvest-digital/dmf-app-qutil/issues/274)) ([87df534](https://github.com/qvest-digital/dmf-app-qutil/commit/87df5341740004ae9ed54fefb9edfee6e34657a0))

## [1.0.0-rc.74](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.73...v1.0.0-rc.74) (2026-12-08)


### Features

* **ui:** show the byte count of each ANC packet in the data preview ([#271](https://github.com/qvest-digital/dmf-app-qutil/issues/271)) ([3a4007c](https://github.com/qvest-digital/dmf-app-qutil/commit/3a4007c0f87fd402be73f2de9db9e23878f3a23c))

## [1.0.0-rc.73](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.72...v1.0.0-rc.73) (2026-12-08)


### Features

* **ui:** keep non-timecode ANC packets on screen while they fade ([#270](https://github.com/qvest-digital/dmf-app-qutil/issues/270)) ([509453c](https://github.com/qvest-digital/dmf-app-qutil/commit/509453c7d8086786e71e7f956694c08ca716096e))


### Miscellaneous

* license the repository under Apache 2.0 ([#267](https://github.com/qvest-digital/dmf-app-qutil/issues/267)) ([a9f1059](https://github.com/qvest-digital/dmf-app-qutil/commit/a9f1059a0fd72159e7a15969c4665daf037a4a83))

## [1.0.0-rc.72](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.71...v1.0.0-rc.72) (2026-12-07)


### Features

* **ui:** show all ANC packet bytes, an ASCII view and decoded payloads ([#265](https://github.com/qvest-digital/dmf-app-qutil/issues/265)) ([ac56b17](https://github.com/qvest-digital/dmf-app-qutil/commit/ac56b17e7cc3d6ee7c5c935b14491c819fc83627))

## [1.0.0-rc.71](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.70...v1.0.0-rc.71) (2026-12-03)


### Dependencies

* **image:** upgrade the alpine packages of the caddy base ([#262](https://github.com/qvest-digital/dmf-app-qutil/issues/262)) ([c230ae9](https://github.com/qvest-digital/dmf-app-qutil/commit/c230ae957a10d4b27e0e9146af26f44cb552c547))


### Continuous Integration

* refresh the OS package layers once a day ([#264](https://github.com/qvest-digital/dmf-app-qutil/issues/264)) ([c1cfd11](https://github.com/qvest-digital/dmf-app-qutil/commit/c1cfd119806c47dd4a048e3de048d67444d7c366))
* **ui:** accept the caddy x/net finding until a fixed release ([#263](https://github.com/qvest-digital/dmf-app-qutil/issues/263)) ([6c38c6b](https://github.com/qvest-digital/dmf-app-qutil/commit/6c38c6be37b084df5be0135e38393a95e3e303e6))
* **ui:** attach an SBOM to the UI image and gate on fixable CVEs ([#260](https://github.com/qvest-digital/dmf-app-qutil/issues/260)) ([b51aab1](https://github.com/qvest-digital/dmf-app-qutil/commit/b51aab1f242238a6d24c09f54a04e505ba26b3d8))

## [1.0.0-rc.70](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.69...v1.0.0-rc.70) (2026-11-27)


### Features

* **ui:** prune outdated claims from the booking pages ([#258](https://github.com/qvest-digital/dmf-app-qutil/issues/258)) ([f499bba](https://github.com/qvest-digital/dmf-app-qutil/commit/f499bba7fd89dbbc0d4f500b89aad227a4599371))

## [1.0.0-rc.69](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.68...v1.0.0-rc.69) (2026-11-26)


### Features

* **flows:** draw every MXL flow from writer to readers in a Flows tab ([#256](https://github.com/qvest-digital/dmf-app-qutil/issues/256)) ([38a4dd2](https://github.com/qvest-digital/dmf-app-qutil/commit/38a4dd217bbd837b93b79af42455e987da59552a))


### Reverts

* watch every reader, its flows and their replication ([#255](https://github.com/qvest-digital/dmf-app-qutil/issues/255)) ([09809ea](https://github.com/qvest-digital/dmf-app-qutil/commit/09809ea57a06bd41da3bdfbfe44de9de0c4f46e6))


### Miscellaneous

* **deps:** bump fast-uri from 3.1.7 to 3.1.9 in /ui ([#230](https://github.com/qvest-digital/dmf-app-qutil/issues/230)) ([6a73749](https://github.com/qvest-digital/dmf-app-qutil/commit/6a73749f8566ca87c8f16920c1cc70369e46b80b))
* **deps:** bump undici from 7.29.0 to 7.30.1 in /ui ([#203](https://github.com/qvest-digital/dmf-app-qutil/issues/203)) ([36cae17](https://github.com/qvest-digital/dmf-app-qutil/commit/36cae17d94cfff0e86d6f05f48b7343014d3c2bc))

## [1.0.0-rc.68](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.67...v1.0.0-rc.68) (2026-11-24)


### Features

* **ui:** keep every flow of an NMOS group in its box ([#254](https://github.com/qvest-digital/dmf-app-qutil/issues/254)) ([b5d7aa8](https://github.com/qvest-digital/dmf-app-qutil/commit/b5d7aa8b5e4805c28788a7fb5d55038de1b5c684))


### Bug Fixes

* **aggregator:** share one Lease list and flag unreadable heartbeats ([#252](https://github.com/qvest-digital/dmf-app-qutil/issues/252)) ([6569595](https://github.com/qvest-digital/dmf-app-qutil/commit/65695951eedc76f05da5ee969fc8860f0ce6cbde))

## [1.0.0-rc.67](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.66...v1.0.0-rc.67) (2026-11-24)


### Bug Fixes

* **aggregator:** take mirror grainAge from the target heartbeat Lease ([#250](https://github.com/qvest-digital/dmf-app-qutil/issues/250)) ([3249bfe](https://github.com/qvest-digital/dmf-app-qutil/commit/3249bfebcb6d1792cb07beb790bd85ddcb18112a))

## [1.0.0-rc.66](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.65...v1.0.0-rc.66) (2026-11-18)


### Features

* **preview:** show the caption text of an ANC data flow ([#248](https://github.com/qvest-digital/dmf-app-qutil/issues/248)) ([97ed6b8](https://github.com/qvest-digital/dmf-app-qutil/commit/97ed6b82a2644207abe6c4be9572f66194f352e1))

## [1.0.0-rc.65](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.64...v1.0.0-rc.65) (2026-11-14)


### Features

* **monitor:** watch every reader, its flows and their replication ([#212](https://github.com/qvest-digital/dmf-app-qutil/issues/212)) ([4195e70](https://github.com/qvest-digital/dmf-app-qutil/commit/4195e70dc01f9ad00ef1a3aae5bad2efc36c2b91))


### Bug Fixes

* **deps:** move every Angular package to 22.2 together ([#246](https://github.com/qvest-digital/dmf-app-qutil/issues/246)) ([dbc1700](https://github.com/qvest-digital/dmf-app-qutil/commit/dbc1700a7790c8df93719c2cb1011a95ec18334d))

## [1.0.0-rc.64](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.63...v1.0.0-rc.64) (2026-11-14)


### Bug Fixes

* **chart:** give a noisy fabric booking the RDMA resource of its node ([#244](https://github.com/qvest-digital/dmf-app-qutil/issues/244)) ([5f0fc63](https://github.com/qvest-digital/dmf-app-qutil/commit/5f0fc63c0aaf0743fc32c61aae9ed513f7651320))

## [1.0.0-rc.63](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.62...v1.0.0-rc.63) (2026-11-14)


### Features

* **ui:** book noisy-neighbour load beside a booking from a new tab ([#243](https://github.com/qvest-digital/dmf-app-qutil/issues/243)) ([a77a7a9](https://github.com/qvest-digital/dmf-app-qutil/commit/a77a7a9b7b0bd5a31cea36b0d3a00674e9716d41))


### Bug Fixes

* **chart:** report a booking ready from its handle's ready flag ([#242](https://github.com/qvest-digital/dmf-app-qutil/issues/242)) ([18e60e6](https://github.com/qvest-digital/dmf-app-qutil/commit/18e60e681c7b93c971d5f2f48d4b6733067447f3))
* **chart:** write one audio PES per AAC frame in the Ross source ([#239](https://github.com/qvest-digital/dmf-app-qutil/issues/239)) ([557acce](https://github.com/qvest-digital/dmf-app-qutil/commit/557acce25bc959ad266fe3a15c69ce833f0381a0))

## [1.0.0-rc.62](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.61...v1.0.0-rc.62) (2026-11-12)


### Features

* **preview:** play a video card in full window ([#236](https://github.com/qvest-digital/dmf-app-qutil/issues/236)) ([569517f](https://github.com/qvest-digital/dmf-app-qutil/commit/569517fb12cb5fd72ce4667d121b82ef641599b1))

## [1.0.0-rc.61](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.60...v1.0.0-rc.61) (2026-11-12)


### Bug Fixes

* **chart:** draw the ZUSPIELER 2 fractal as a sierpinski triangle ([#234](https://github.com/qvest-digital/dmf-app-qutil/issues/234)) ([8452af9](https://github.com/qvest-digital/dmf-app-qutil/commit/8452af95054192abda1ef66fec71f1098d22475b))

## [1.0.0-rc.60](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.59...v1.0.0-rc.60) (2026-11-08)


### Features

* **chart:** render ExternalSecrets at the external-secrets.io/v1 API ([#232](https://github.com/qvest-digital/dmf-app-qutil/issues/232)) ([3b4978e](https://github.com/qvest-digital/dmf-app-qutil/commit/3b4978e0ad0085ebf91f324a797cfc7d3c3c528f))

## [1.0.0-rc.59](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.58...v1.0.0-rc.59) (2026-10-31)


### Features

* **preview:** let the media server decide where a preview is encoded ([#228](https://github.com/qvest-digital/dmf-app-qutil/issues/228)) ([2824bbd](https://github.com/qvest-digital/dmf-app-qutil/commit/2824bbd23824812747f373cfc03959e93a4e559b))


### Miscellaneous

* **deps-dev:** bump hono from 4.13.7 to 4.13.13 in /ui ([#217](https://github.com/qvest-digital/dmf-app-qutil/issues/217)) ([44eebde](https://github.com/qvest-digital/dmf-app-qutil/commit/44eebdef9a8e6958e5b98fdfa376eccc6ee66793))
* **deps-dev:** bump proxy-addr from 2.0.7 to 2.0.8 in /ui ([#199](https://github.com/qvest-digital/dmf-app-qutil/issues/199)) ([2935c5d](https://github.com/qvest-digital/dmf-app-qutil/commit/2935c5ddf3d271508aa851351d0331027e439043))
* **deps:** bump source-map-js from 1.2.1 to 1.2.2 in /ui ([#200](https://github.com/qvest-digital/dmf-app-qutil/issues/200)) ([6401fb2](https://github.com/qvest-digital/dmf-app-qutil/commit/6401fb2ce6a1ea66c5b02d17ff28ce0d0da5b42f))

## [1.0.0-rc.58](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.57...v1.0.0-rc.58) (2026-10-28)


### Features

* **ui:** preview flows in MXL domains the media server mounts ([#226](https://github.com/qvest-digital/dmf-app-qutil/issues/226)) ([e557e07](https://github.com/qvest-digital/dmf-app-qutil/commit/e557e072079d63816e2da419860118934f80ae3f))


### Bug Fixes

* **ui:** say a flow outside the primary domain does not preview ([#224](https://github.com/qvest-digital/dmf-app-qutil/issues/224)) ([feb4df8](https://github.com/qvest-digital/dmf-app-qutil/commit/feb4df8516386ad88b50852ec4c308e963f67ce1))

## [1.0.0-rc.57](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.56...v1.0.0-rc.57) (2026-10-25)


### Features

* **ui:** list and book against MXL redundancy sets ([#223](https://github.com/qvest-digital/dmf-app-qutil/issues/223)) ([0a12a52](https://github.com/qvest-digital/dmf-app-qutil/commit/0a12a5274eefd5f9c4b860a61c79ba1c03514bcc))


### Continuous Integration

* **chart:** install pyyaml before the chart tests ([#220](https://github.com/qvest-digital/dmf-app-qutil/issues/220)) ([824a956](https://github.com/qvest-digital/dmf-app-qutil/commit/824a956293d8fbf92067a7a8089715f11cd77d52))

## [1.0.0-rc.56](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.55...v1.0.0-rc.56) (2026-10-23)


### Bug Fixes

* **bookings:** show an RFC 9562 flow id in the parameters placeholder ([e8fa444](https://github.com/qvest-digital/dmf-app-qutil/commit/e8fa444b38a31b8b0022a55ba09ee7611fdaf6f0))
* **chart:** give the demo writers and ingests RFC 9562 flow ids ([e8fa444](https://github.com/qvest-digital/dmf-app-qutil/commit/e8fa444b38a31b8b0022a55ba09ee7611fdaf6f0))

## [1.0.0-rc.55](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.54...v1.0.0-rc.55) (2026-10-22)


### Features

* **generators:** link booked names to their ring pages ([#216](https://github.com/qvest-digital/dmf-app-qutil/issues/216)) ([ee8a40d](https://github.com/qvest-digital/dmf-app-qutil/commit/ee8a40d5803396403ae524629b516ff56f2de0bb))


### Miscellaneous

* **chart:** point the default GHCR pull key at the shared master ([#213](https://github.com/qvest-digital/dmf-app-qutil/issues/213)) ([dd4d8a5](https://github.com/qvest-digital/dmf-app-qutil/commit/dd4d8a5685f1a960737f2687c12d59c81cd19ef5))

## [1.0.0-rc.54](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.53...v1.0.0-rc.54) (2026-10-19)


### Features

* **generators:** offer UHD and rates up to 240/1, sized per booking ([#211](https://github.com/qvest-digital/dmf-app-qutil/issues/211)) ([0a6e4af](https://github.com/qvest-digital/dmf-app-qutil/commit/0a6e4af2898a803af123c6dd5c60394cf7242e2d))
* **ui:** book any catalog class from a Bookings tab ([#190](https://github.com/qvest-digital/dmf-app-qutil/issues/190)) ([1a20d94](https://github.com/qvest-digital/dmf-app-qutil/commit/1a20d94e60d70f21d6c27e24d4c18502936deac5))


### Miscellaneous

* **deps:** bump @vitest/mocker and vitest in /ui ([#180](https://github.com/qvest-digital/dmf-app-qutil/issues/180)) ([0367154](https://github.com/qvest-digital/dmf-app-qutil/commit/03671540d74c95471baf4e8114fae6302dbbdb07))

## [1.0.0-rc.53](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.52...v1.0.0-rc.53) (2026-10-19)


### Features

* **generators:** book readers of any flow by id ([#208](https://github.com/qvest-digital/dmf-app-qutil/issues/208)) ([4f47511](https://github.com/qvest-digital/dmf-app-qutil/commit/4f475119b77856f61993bf9c78177837a1335bec))


### Miscellaneous

* **deps-dev:** bump ip-address from 10.3.1 to 10.7.2 in /ui ([#193](https://github.com/qvest-digital/dmf-app-qutil/issues/193)) ([2bb91b2](https://github.com/qvest-digital/dmf-app-qutil/commit/2bb91b23053be8c6a227fabf1715a796c1e5a72f))

## [1.0.0-rc.52](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.51...v1.0.0-rc.52) (2026-10-19)


### Features

* **generators:** book readers that pull a generator's flows to a node ([#207](https://github.com/qvest-digital/dmf-app-qutil/issues/207)) ([5374254](https://github.com/qvest-digital/dmf-app-qutil/commit/53742542126e2576d45e2e0da3d50ffe226629eb))


### Miscellaneous

* **deps-dev:** bump hono from 4.13.1 to 4.13.7 in /ui ([#179](https://github.com/qvest-digital/dmf-app-qutil/issues/179)) ([8baaffa](https://github.com/qvest-digital/dmf-app-qutil/commit/8baaffa805793e27139b74a40d7a1ad94cfd554a))

## [1.0.0-rc.51](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.50...v1.0.0-rc.51) (2026-10-19)


### Features

* **generators:** book several copies and pin to a node by name ([#201](https://github.com/qvest-digital/dmf-app-qutil/issues/201)) ([f30bc99](https://github.com/qvest-digital/dmf-app-qutil/commit/f30bc991c990f52cfc553154c3538e6c8bba55c8))


### Miscellaneous

* **deps:** bump fast-uri from 3.1.5 to 3.1.7 in /ui ([#174](https://github.com/qvest-digital/dmf-app-qutil/issues/174)) ([abc9dac](https://github.com/qvest-digital/dmf-app-qutil/commit/abc9dac5b0a3465c7c3d9fef6acc239abc1f6262))

## [1.0.0-rc.50](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.49...v1.0.0-rc.50) (2026-10-02)


### Bug Fixes

* **aggregator:** encode previews at 25 frames a second ([#196](https://github.com/qvest-digital/dmf-app-qutil/issues/196)) ([b5a6190](https://github.com/qvest-digital/dmf-app-qutil/commit/b5a61904e01b832acd80a7b943423322bb6e3643))

## [1.0.0-rc.49](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.48...v1.0.0-rc.49) (2026-10-02)


### Bug Fixes

* **chart:** give the second test source the CPU it now draws ([#194](https://github.com/qvest-digital/dmf-app-qutil/issues/194)) ([def84a2](https://github.com/qvest-digital/dmf-app-qutil/commit/def84a26d7186de8b0a04757bbde6aa6eeec042c))

## [1.0.0-rc.48](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.47...v1.0.0-rc.48) (2026-09-28)


### Features

* **chart:** run a standing SRT listener for the Ross SSG ([#191](https://github.com/qvest-digital/dmf-app-qutil/issues/191)) ([b498df7](https://github.com/qvest-digital/dmf-app-qutil/commit/b498df78f7cf5fbd3f5d15d6e2a769a8c139b324))

## [1.0.0-rc.47](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.46...v1.0.0-rc.47) (2026-09-24)


### Features

* **chart:** run the demo sources at 1080p50 ([#187](https://github.com/qvest-digital/dmf-app-qutil/issues/187)) ([fed9339](https://github.com/qvest-digital/dmf-app-qutil/commit/fed93397482767d51341e4d3702db2c97e5c167b))

## [1.0.0-rc.46](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.45...v1.0.0-rc.46) (2026-09-23)


### Features

* **chart:** book the grain reader the ring section reads ([#186](https://github.com/qvest-digital/dmf-app-qutil/issues/186)) ([7269542](https://github.com/qvest-digital/dmf-app-qutil/commit/72695421993b2357aea213cf6837856e5a06ea9a))

## [1.0.0-rc.45](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.44...v1.0.0-rc.45) (2026-09-18)


### Features

* **flows:** snapshot a flow's ring and show each grain ([f3fbee8](https://github.com/qvest-digital/dmf-app-qutil/commit/f3fbee812f00fae17f8b20e3b8aa9e4af115e7d4))
* **ui:** carry the Qutil mark into the tab icon ([5f38e97](https://github.com/qvest-digital/dmf-app-qutil/commit/5f38e97758e2470e2969464693417f4862bdcefc))
* **ui:** name the app Qutil and give it a mark ([5f38e97](https://github.com/qvest-digital/dmf-app-qutil/commit/5f38e97758e2470e2969464693417f4862bdcefc))
* **ui:** name the first tab Diagnostics ([5f38e97](https://github.com/qvest-digital/dmf-app-qutil/commit/5f38e97758e2470e2969464693417f4862bdcefc))
* **ui:** scroll the panel and the previews apart ([8fe8357](https://github.com/qvest-digital/dmf-app-qutil/commit/8fe83572b57ebf69fe6b318d213f2aea8b9a5d0b))


### Bug Fixes

* **flows:** draw the waveform for the first window shown ([f3fbee8](https://github.com/qvest-digital/dmf-app-qutil/commit/f3fbee812f00fae17f8b20e3b8aa9e4af115e7d4))
* **ui:** hold the preview column open from the start ([8fe8357](https://github.com/qvest-digital/dmf-app-qutil/commit/8fe83572b57ebf69fe6b318d213f2aea8b9a5d0b))

## [1.0.0-rc.44](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.43...v1.0.0-rc.44) (2026-09-06)


### Features

* **flows:** copy a flow id, and name the fabric carrying it ([f571b5c](https://github.com/qvest-digital/dmf-app-qutil/commit/f571b5ce8e04fd102541f8766cfe326a286355fc))
* **flows:** head a group with its name and a paired preview ([f571b5c](https://github.com/qvest-digital/dmf-app-qutil/commit/f571b5ce8e04fd102541f8766cfe326a286355fc))


### Bug Fixes

* **preview:** ask for the path again when a hidden tab comes back ([f571b5c](https://github.com/qvest-digital/dmf-app-qutil/commit/f571b5ce8e04fd102541f8766cfe326a286355fc))

## [1.0.0-rc.43](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.42...v1.0.0-rc.43) (2026-09-03)


### Features

* **preview:** connect and meter every pair of a wide audio flow ([#175](https://github.com/qvest-digital/dmf-app-qutil/issues/175)) ([01d216d](https://github.com/qvest-digital/dmf-app-qutil/commit/01d216d528c3227d1ce88348f6fa384759ac6f91))

## [1.0.0-rc.42](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.41...v1.0.0-rc.42) (2026-09-03)


### Features

* **qutil:** show the external address a booked function publishes ([#171](https://github.com/qvest-digital/dmf-app-qutil/issues/171)) ([3006a1f](https://github.com/qvest-digital/dmf-app-qutil/commit/3006a1fa06b7446ed0613498927e0e561f3c4f9b))


### Bug Fixes

* **preview:** meter the audible pair where it comes from ([#173](https://github.com/qvest-digital/dmf-app-qutil/issues/173)) ([71c6937](https://github.com/qvest-digital/dmf-app-qutil/commit/71c6937e43edbd6a883bef341fbbd9ab446c5434))


### Performance

* **aggregator:** encode a preview at superfast ([#170](https://github.com/qvest-digital/dmf-app-qutil/issues/170)) ([8854223](https://github.com/qvest-digital/dmf-app-qutil/commit/88542239eeabf7f08afb545ef5799e0b8eb4d8c7))

## [1.0.0-rc.41](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.40...v1.0.0-rc.41) (2026-08-31)


### Bug Fixes

* **aggregator:** stop a slow poll cycle from consuming the pod ([#168](https://github.com/qvest-digital/dmf-app-qutil/issues/168)) ([8a250d5](https://github.com/qvest-digital/dmf-app-qutil/commit/8a250d50c44b55211bb4b230c8f21c2bdf7f8f15))

## [1.0.0-rc.40](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.39...v1.0.0-rc.40) (2026-08-30)


### Bug Fixes

* **preview:** poll the ANC grain often enough to read as a timecode ([#166](https://github.com/qvest-digital/dmf-app-qutil/issues/166)) ([47889b7](https://github.com/qvest-digital/dmf-app-qutil/commit/47889b78fb7350447769e27a53ad44ae8c862bc8))

## [1.0.0-rc.39](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.38...v1.0.0-rc.39) (2026-08-30)


### Features

* **chart:** book the ANC reader and resolve it from its claim ([#164](https://github.com/qvest-digital/dmf-app-qutil/issues/164)) ([e695fd4](https://github.com/qvest-digital/dmf-app-qutil/commit/e695fd428d8c6562a8a743cb746fee3985e01a0d))

## [1.0.0-rc.38](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.37...v1.0.0-rc.38) (2026-08-28)


### Bug Fixes

* **preview:** recover a WHEP card that stops after it connected ([#162](https://github.com/qvest-digital/dmf-app-qutil/issues/162)) ([db81e26](https://github.com/qvest-digital/dmf-app-qutil/commit/db81e269504fcc422f6635f96a20cb5385c5982e))

## [1.0.0-rc.37](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.36...v1.0.0-rc.37) (2026-08-27)


### Features

* **ui:** join a group's flow rows into one box ([8ccebf1](https://github.com/qvest-digital/dmf-app-qutil/commit/8ccebf13031e72814c43f463dc37997fefd8fafa))


### Bug Fixes

* **ui:** parse a group hint the way the register defines it ([8ccebf1](https://github.com/qvest-digital/dmf-app-qutil/commit/8ccebf13031e72814c43f463dc37997fefd8fafa))
* **ui:** take a group member's track from its format, not its role ([8ccebf1](https://github.com/qvest-digital/dmf-app-qutil/commit/8ccebf13031e72814c43f463dc37997fefd8fafa))

## [1.0.0-rc.36](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.35...v1.0.0-rc.36) (2026-08-27)


### Bug Fixes

* **chart:** reprovision the ANC booking on drift ([#159](https://github.com/qvest-digital/dmf-app-qutil/issues/159)) ([8080787](https://github.com/qvest-digital/dmf-app-qutil/commit/80807870efc5bdece143f00cdff658c044240cd1))

## [1.0.0-rc.35](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.34...v1.0.0-rc.35) (2026-08-27)


### Bug Fixes

* **chart:** make the ANC booking reach the function ([#157](https://github.com/qvest-digital/dmf-app-qutil/issues/157)) ([99751f4](https://github.com/qvest-digital/dmf-app-qutil/commit/99751f4d001a3a89a938f7c67a1e4919cba9e182))

## [1.0.0-rc.34](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.33...v1.0.0-rc.34) (2026-08-27)


### Features

* **chart:** carry the ANC producer's booking ([#139](https://github.com/qvest-digital/dmf-app-qutil/issues/139)) ([657cd5e](https://github.com/qvest-digital/dmf-app-qutil/commit/657cd5e9e0e444cf13f0c8528c609309592a92ae))


### Bug Fixes

* **aggregator:** refuse a channel pair the flow does not carry ([#154](https://github.com/qvest-digital/dmf-app-qutil/issues/154)) ([3f34f86](https://github.com/qvest-digital/dmf-app-qutil/commit/3f34f86b900df52aad87ffa7515156ea287e0b85))

## [1.0.0-rc.33](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.32...v1.0.0-rc.33) (2026-08-27)


### Bug Fixes

* **preview:** stop a slow answer spending the connection's budget ([#151](https://github.com/qvest-digital/dmf-app-qutil/issues/151)) ([00cee92](https://github.com/qvest-digital/dmf-app-qutil/commit/00cee9229ba94462f48539c527dadd3708e8eeb8))

## [1.0.0-rc.32](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.31...v1.0.0-rc.32) (2026-08-27)


### Bug Fixes

* **preview:** open an audio card the way a video one is opened ([#149](https://github.com/qvest-digital/dmf-app-qutil/issues/149)) ([9885a21](https://github.com/qvest-digital/dmf-app-qutil/commit/9885a218d2e18b5d3c08f1567edd41dbbaece77b))

## [1.0.0-rc.31](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.30...v1.0.0-rc.31) (2026-08-27)


### Bug Fixes

* **aggregator:** reuse a joined path only while it is configured ([#147](https://github.com/qvest-digital/dmf-app-qutil/issues/147)) ([1c90d4b](https://github.com/qvest-digital/dmf-app-qutil/commit/1c90d4b2e7444a64ca4a9b9aa5caeb2531f0b9a9))

## [1.0.0-rc.30](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.29...v1.0.0-rc.30) (2026-08-27)


### Bug Fixes

* **ui:** give a data flow its own format badge ([da762e6](https://github.com/qvest-digital/dmf-app-qutil/commit/da762e62acfe3263cfd5863cbdf844573349bc10))
* **ui:** make the video badge label legible ([da762e6](https://github.com/qvest-digital/dmf-app-qutil/commit/da762e62acfe3263cfd5863cbdf844573349bc10))

## [1.0.0-rc.29](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.28...v1.0.0-rc.29) (2026-08-27)


### Bug Fixes

* **preview:** use the relay the media server names ([#144](https://github.com/qvest-digital/dmf-app-qutil/issues/144)) ([6964afa](https://github.com/qvest-digital/dmf-app-qutil/commit/6964afaad72446bd868bbaa971b9370eae053c71))

## [1.0.0-rc.28](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.27...v1.0.0-rc.28) (2026-08-27)


### Bug Fixes

* **preview:** present a CDN token so HLS stops answering 401 ([#141](https://github.com/qvest-digital/dmf-app-qutil/issues/141)) ([488bf2a](https://github.com/qvest-digital/dmf-app-qutil/commit/488bf2a04159271843d4b836dfc0318850eaf2e3))

## [1.0.0-rc.27](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.26...v1.0.0-rc.27) (2026-08-27)


### Features

* **preview:** let the media server read audio flows itself ([93ef16e](https://github.com/qvest-digital/dmf-app-qutil/commit/93ef16e3e51fbb6e98c76396af81a6d2511d5a90))


### Bug Fixes

* **aggregator:** wait for a mirror before giving up on a source ([93ef16e](https://github.com/qvest-digital/dmf-app-qutil/commit/93ef16e3e51fbb6e98c76396af81a6d2511d5a90))

## [1.0.0-rc.26](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.25...v1.0.0-rc.26) (2026-08-26)


### Features

* **preview:** play a video flow together with its audio ([#134](https://github.com/qvest-digital/dmf-app-qutil/issues/134)) ([8a3ef8a](https://github.com/qvest-digital/dmf-app-qutil/commit/8a3ef8a4e6496bc5d688b957ab79b6032da5f98b))
* **preview:** play video over WHEP, with HLS as the fallback ([#133](https://github.com/qvest-digital/dmf-app-qutil/issues/133)) ([bf5bc70](https://github.com/qvest-digital/dmf-app-qutil/commit/bf5bc705220b56886674ede1686e379fa5ee80dd))


### Bug Fixes

* **aggregator:** leave the IDR period to the media server ([#131](https://github.com/qvest-digital/dmf-app-qutil/issues/131)) ([3f3ec8f](https://github.com/qvest-digital/dmf-app-qutil/commit/3f3ec8f00de0080417e05fe5dcba5211ea767a95))
* **aggregator:** stop preview paths encoding for nobody ([#132](https://github.com/qvest-digital/dmf-app-qutil/issues/132)) ([76ddf19](https://github.com/qvest-digital/dmf-app-qutil/commit/76ddf19072987901320ce142f7a8db72cf1c6e31))
* **compositor:** publish to the media server's origin service ([#135](https://github.com/qvest-digital/dmf-app-qutil/issues/135)) ([b3a78e9](https://github.com/qvest-digital/dmf-app-qutil/commit/b3a78e9d0cc0c8e67256b430c424e6215410e1e7))
* **ui:** hold a preview session to one media server replica ([#136](https://github.com/qvest-digital/dmf-app-qutil/issues/136)) ([f0b0b86](https://github.com/qvest-digital/dmf-app-qutil/commit/f0b0b86d72c03245557655d2b42b7bb29c2fca8b))

## [1.0.0-rc.25](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.24...v1.0.0-rc.25) (2026-08-12)


### Features

* **ui:** allow an animated pattern at any frame size ([#129](https://github.com/qvest-digital/dmf-app-qutil/issues/129)) ([d6bde89](https://github.com/qvest-digital/dmf-app-qutil/commit/d6bde8946ea8d75c5af2a8e709377eaf4d5c7d50))

## [1.0.0-rc.24](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.23...v1.0.0-rc.24) (2026-08-12)


### Features

* **ui:** book writer generators from a Generators page ([#127](https://github.com/qvest-digital/dmf-app-qutil/issues/127)) ([bdf2ea8](https://github.com/qvest-digital/dmf-app-qutil/commit/bdf2ea8d327863321409a25f2459d16c26d0271f))

## [1.0.0-rc.23](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.22...v1.0.0-rc.23) (2026-08-12)


### Features

* **ui:** reduce the app to the multiviewer with preview cards ([#124](https://github.com/qvest-digital/dmf-app-qutil/issues/124)) ([b999dc3](https://github.com/qvest-digital/dmf-app-qutil/commit/b999dc3a5eeb49518be7c44107c9ed29df39fa31))

## [1.0.0-rc.22](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.21...v1.0.0-rc.22) (2026-08-10)


### Bug Fixes

* **qutil:** size the SRT generators per pattern ([#122](https://github.com/qvest-digital/dmf-app-qutil/issues/122)) ([6ecc6ad](https://github.com/qvest-digital/dmf-app-qutil/commit/6ecc6adbce7ef821ad090cda7f9920a58233d1e8))


### Miscellaneous

* **deps-dev:** bump hono from 4.12.32 to 4.13.1 in /ui ([#114](https://github.com/qvest-digital/dmf-app-qutil/issues/114)) ([0189eeb](https://github.com/qvest-digital/dmf-app-qutil/commit/0189eeb4714560bf9c07b5de41852e6a0937e463))
* **deps:** bump fast-uri from 3.1.4 to 3.1.5 in /ui ([#111](https://github.com/qvest-digital/dmf-app-qutil/issues/111)) ([22756c9](https://github.com/qvest-digital/dmf-app-qutil/commit/22756c959aeb9116f010829f15cdd8e200dd2466))

## [1.0.0-rc.21](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.20...v1.0.0-rc.21) (2026-08-09)


### Bug Fixes

* **preview:** ease the channel meters instead of rate-limiting them ([#120](https://github.com/qvest-digital/dmf-app-qutil/issues/120)) ([bc867ba](https://github.com/qvest-digital/dmf-app-qutil/commit/bc867ba57698cf8783692ad2c408dd985302d88f))

## [1.0.0-rc.20](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.19...v1.0.0-rc.20) (2026-08-09)


### Bug Fixes

* **preview:** drive the channel meters at frame rate ([#119](https://github.com/qvest-digital/dmf-app-qutil/issues/119)) ([9355038](https://github.com/qvest-digital/dmf-app-qutil/commit/9355038b93bf77478128bf0b85631e0b1f4043fa))
* **qutil:** run the SRT generators on the host network ([#117](https://github.com/qvest-digital/dmf-app-qutil/issues/117)) ([0871920](https://github.com/qvest-digital/dmf-app-qutil/commit/0871920fa9a9430948a3bb50b7b75f4e19f11ca5))

## [1.0.0-rc.19](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.18...v1.0.0-rc.19) (2026-08-09)


### Features

* **preview:** pick which channel pair of an audio flow to hear ([#115](https://github.com/qvest-digital/dmf-app-qutil/issues/115)) ([aac919d](https://github.com/qvest-digital/dmf-app-qutil/commit/aac919da66fd981100dd88c487d82272df36919d))

## [1.0.0-rc.18](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.17...v1.0.0-rc.18) (2026-08-09)


### ⚠ BREAKING CHANGES

* **qutil:** srtIngest.sources replaces the hardcoded bridge names, and testSources.sources takes claim and port instead of target. testSources.bridgeSecretName is gone; the name now comes from srtIngest.passphrase.secretName.

### Features

* **qutil:** book the SRT ingests instead of dialling deployments ([#112](https://github.com/qvest-digital/dmf-app-qutil/issues/112)) ([bbd311b](https://github.com/qvest-digital/dmf-app-qutil/commit/bbd311bdf613cbee211d58acd1412480462d83dc))

## [1.0.0-rc.17](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.16...v1.0.0-rc.17) (2026-08-03)


### Bug Fixes

* **chart:** size each writer to the pattern it generates ([#109](https://github.com/qvest-digital/dmf-app-qutil/issues/109)) ([9cd04ec](https://github.com/qvest-digital/dmf-app-qutil/commit/9cd04ec5317c54fa11d63e485a015bbf165cbc2e))

## [1.0.0-rc.16](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.15...v1.0.0-rc.16) (2026-08-03)


### Bug Fixes

* **ui:** reload the manifest when a player outlives its path ([#107](https://github.com/qvest-digital/dmf-app-qutil/issues/107)) ([402019c](https://github.com/qvest-digital/dmf-app-qutil/commit/402019c42476d8810ded29a6f3ce509ef3fd46e7))

## [1.0.0-rc.15](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.14...v1.0.0-rc.15) (2026-08-03)


### Features

* **chart:** let the booked functions follow their inputs ([#105](https://github.com/qvest-digital/dmf-app-qutil/issues/105)) ([35c2442](https://github.com/qvest-digital/dmf-app-qutil/commit/35c24424a5d5be014c9cae06d703f7a14f6e8439))

## [1.0.0-rc.14](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.13...v1.0.0-rc.14) (2026-08-03)


### Bug Fixes

* **ui:** recover a tile from a fatal playback error ([#103](https://github.com/qvest-digital/dmf-app-qutil/issues/103)) ([ad17a23](https://github.com/qvest-digital/dmf-app-qutil/commit/ad17a23ca9af36971be4139082fe92bd368cb14c))

## [1.0.0-rc.13](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.12...v1.0.0-rc.13) (2026-08-03)


### Bug Fixes

* **chart:** keep appVersion on the release version ([#100](https://github.com/qvest-digital/dmf-app-qutil/issues/100)) ([dc6d68e](https://github.com/qvest-digital/dmf-app-qutil/commit/dc6d68ef7f1e6bdc76594e5ce4042858da38f96b))

## [1.0.0-rc.12](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.11...v1.0.0-rc.12) (2026-08-03)


### Bug Fixes

* **chart:** stop repeating a label the helper already sets ([#98](https://github.com/qvest-digital/dmf-app-qutil/issues/98)) ([8262d4a](https://github.com/qvest-digital/dmf-app-qutil/commit/8262d4a31683829b8ceb679bc4cb188680ea5034))

## [1.0.0-rc.11](https://github.com/qvest-digital/dmf-app-qutil/compare/v1.0.0-rc.10...v1.0.0-rc.11) (2026-08-03)


### Features

* **chart:** package the app and its bookings as a chart ([#94](https://github.com/qvest-digital/dmf-app-qutil/issues/94)) ([7e6e7c7](https://github.com/qvest-digital/dmf-app-qutil/commit/7e6e7c779a3872740a2b50fac167fff793ea738d))
* **multiviewer:** serve the tiles from paths made on request ([#95](https://github.com/qvest-digital/dmf-app-qutil/issues/95)) ([8c41275](https://github.com/qvest-digital/dmf-app-qutil/commit/8c412757a4bc077533ca905c15564402cb5af987))


### Miscellaneous

* shed the compositor and document the app as a booking consumer ([#93](https://github.com/qvest-digital/dmf-app-qutil/issues/93)) ([d02feae](https://github.com/qvest-digital/dmf-app-qutil/commit/d02feae7c15c1456d4f950b915371ec654752c50))

## [1.0.0-rc.10](https://github.com/qvest-digital/mxl-dmf-demo-app/compare/v1.0.0-rc.9...v1.0.0-rc.10) (2026-08-01)


### Bug Fixes

* **k8s:** fold the audio preview into the mediamtx pod ([#91](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/91)) ([84d15eb](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/84d15eb78abdefaf15521ef0e42641720ef903bf))

## [1.0.0-rc.9](https://github.com/qvest-digital/mxl-dmf-demo-app/compare/v1.0.0-rc.8...v1.0.0-rc.9) (2026-07-31)


### Bug Fixes

* **k8s:** drop the anti-affinity on the role label ([#89](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/89)) ([854c858](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/854c858734bf985fc1270e98e0af5de6933c8fd6))

## [1.0.0-rc.8](https://github.com/qvest-digital/mxl-dmf-demo-app/compare/v1.0.0-rc.7...v1.0.0-rc.8) (2026-07-31)


### Bug Fixes

* **k8s:** split the bookings out of the production tree ([#87](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/87)) ([af98f9c](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/af98f9cb453b8063423888d87189df7102c398e0))

## [1.0.0-rc.7](https://github.com/qvest-digital/mxl-dmf-demo-app/compare/v1.0.0-rc.6...v1.0.0-rc.7) (2026-07-31)


### Features

* **k8s:** book the writers from the catalog ([#86](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/86)) ([0a50d66](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/0a50d66c0d04d28d9e0c84d551b6c344e96e2c40))


### Continuous Integration

* spare update bots the subject length limit ([#84](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/84)) ([f392a1d](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/f392a1de135a36ceab6b34eb3d8432c6294c54fb))

## [1.0.0-rc.6](https://github.com/qvest-digital/mxl-dmf-demo-app/compare/v1.0.0-rc.5...v1.0.0-rc.6) (2026-07-30)


### Bug Fixes

* **audio-preview:** force the mpeg4-generic AAC payloader, and watch … ([#83](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/83)) ([d43e9ad](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d43e9adf28b2216b3313dcbe587c13e92d4fe4a6))
* **audio-preview:** publish AAC alongside Opus so the HLS fallback works ([#82](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/82)) ([849fb2b](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/849fb2b9eeb4e0468b8130e58eb171442001516d))
* **k8s:** restore audio-preview and audio-testsrc to the resource list ([#79](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/79)) ([6511ae1](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/6511ae19f34f3452806db584cbf45ac711c7b900))
* **metrics:** name the unreachable backend when a preview fails ([#80](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/80)) ([0b6ed71](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/0b6ed71a19ae41887039e06e883a9fc0c2ba6bb8))

## [1.0.0-rc.5](https://github.com/qvest-digital/mxl-dmf-demo-app/compare/v1.0.0-rc.4...v1.0.0-rc.5) (2026-07-30)


### ⚠ BREAKING CHANGES

* **ui:** legacy migration from something to angular ([#77](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/77))

### Features

* **ui:** legacy migration from something to angular ([#77](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/77)) ([c127304](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/c127304fb8f76486043e2568275d6eab207632c1))


### Bug Fixes

* **multiviewer:** origin dot read a condition most flows never carry ([#72](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/72)) ([2a7d6b2](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/2a7d6b20a84fb1cf8a731f6d1a292174b745edb0))


### Continuous Integration

* gate pull request titles on the release vocabulary ([#78](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/78)) ([7fdafc1](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/7fdafc17858c86e788cf6b48450684aadc0b4ae1))

## [1.0.0-rc.4](https://github.com/qvest-digital/mxl-dmf-demo-app/compare/v1.0.0-rc.3...v1.0.0-rc.4) (2026-07-23)


### Bug Fixes

* **k8s:** mount /run/mxl directory for intent socket access ([#69](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/69)) ([8092e65](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/8092e65eb1e5f76c3b52261e5e6600ea6c2673f6))
* **k8s:** parameterize WebRTC ICE hostname per environment ([#70](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/70)) ([0961461](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/096146174a71c9dc7f062fd557167b5eabdfc6e1))

## [1.0.0-rc.3](https://github.com/qvest-digital/mxl-dmf-demo-app/compare/v1.0.0-rc.2...v1.0.0-rc.3) (2026-07-23)


### Bug Fixes

* **k8s:** keep mediamtx off LB-excluded nodes ([a6f7a6f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/a6f7a6f2c5d3af8c72a347a5a14df21b7b2a13bc))
* **k8s:** keep mediamtx off LB-excluded nodes ([1930f1b](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/1930f1b2c637c76a6ea2a50c87a8e2a7593695c9))
* **multiviewer:** drop dead WebRTC stream before HLS fallback ([b834827](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/b83482738a95d291c52b12e4069411c993300a04))
* **multiviewer:** reattach WebRTC stream after scene switch ([0d046a7](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/0d046a799044e14c2ad88915ddf0e41a2bbdda76))
* reattach WebRTC stream after scene switch ([683d9c7](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/683d9c76a9dfc51a773bff7eece203ecf5d29507))

## [1.0.0-rc.2](https://github.com/qvest-digital/mxl-dmf-demo-app/compare/v1.0.0-rc.1...v1.0.0-rc.2) (2026-07-21)


### Bug Fixes

* **multiviewer:** stop degrading Google Meet (background decode + reconnect leak) ([#59](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/59)) ([22ff055](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/22ff0556cf5e9fa07a021d44a8a6ae2e7ed565a4))


### Miscellaneous

* **k8s:** drop pod affinity and anti-affinity rules ([#62](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/62)) ([217077a](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/217077aa45ea45809e8d7c9413021329ba817b7e))
* **k8s:** drop the manual MxlReceiver CRs ([#64](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/64)) ([502ce78](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/502ce782116bef72da98076343c1cf5b152c2fdd))

## [1.0.0-rc.1](https://github.com/qvest-digital/mxl-dmf-demo-app/compare/v1.0.0-rc.0...v1.0.0-rc.1) (2026-07-20)


### Features

* 4th stream (checkers, local on n04) + 720p + always-on sources ([ab65796](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/ab6579615a332ad9d1f09a4358b4b8db9f8c15b6))
* 8-tile MXL grid + SRT comparison baseline; drop unused SRT loops ([0c1af10](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/0c1af1007a958644f4ef399b3e3c42e91b94a657))
* 9-tile multiviewer, drop mxl-stream SRT bridge, crusty UI ([63a8713](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/63a87138df02b286d42bcbd1f6eabc9252a08a28))
* add live MXL stream viewer via MediaMTX ([3d9319e](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/3d9319eff229ba165bfb8402de8754fb75151415))
* add SINTEL 24/7 loop channel (S3-hosted CC-BY MP4) ([d4af4a7](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d4af4a733dae8cac6aaf7ae54734967afbb82be4))
* add stream metrics dashboard and event log to player page ([d6fa113](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d6fa113bafd03950c942c15b87596fe5b2b32e44))
* **booking:** phases, signal path, and a screen that fits ([#46](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/46)) ([4f2cf18](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/4f2cf187354bc157d149680f94d172f4b801d6d9))
* bring back compositor as a Composite tab ([32d1f09](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/32d1f09cd08004827237aaa48072ae1d8cdee4a1))
* bring back the compositor as a Composite tab ([9b281cb](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/9b281cbc94d9a573ba17dd7a3a03d882de269184))
* **ci:** add pr_env dispatch support for terraform PR env integration ([2b42363](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/2b423639488a0d5e951b239b4f76d422914b723d))
* **ci:** add pr_env dispatch support for terraform PR env integration ([2a259a4](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/2a259a45c0fcb389e9d92aec03ad08547c58718e))
* **ci:** add workflow_call trigger with pr_env/ref for PR env integration ([d6b6071](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d6b607133253afb2fee6172d46fc046a25ba7adf))
* **composite:** expand to nine MXL flows for full 3x3 grid ([103de0f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/103de0ffecf482b3065b2671d942f49308e03fbd))
* **composite:** scale back to eight MXL flows after writer race fix ([1e3c239](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/1e3c2393f5213bd271fe17ad8d4a4cb3bea74514))
* **compositor:** bump HLS quality — faster preset, 6 Mbps, main profile ([9a57306](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/9a573069b7199ca6cb283a91382080effbb4c4f6))
* **compositor:** libmxl-based multi-flow GStreamer compositor ([c7f88bc](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/c7f88bcd37b418b23628b4883db575c3207edd2f))
* **compositor:** mxl-k8s variant — runtime libmxl matches gateway ([692662f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/692662f116fe3426ceac5d0e7d797b48a998a3aa))
* **compositor:** mxl-k8s-compatible variant (libmxl ABI matches gateway) ([fd96656](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/fd96656587beb8c8ce87bdfeb09ebee1bc8bb78c))
* **compositor:** self-heal reader on flow switch / recreation ([#10](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/10)) ([ab085a7](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/ab085a7be3da48895030e90d2f9f55727aa039c7))
* **compositor:** take source tile resolution from env ([abcba4e](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/abcba4e812c7d56dafaa9a533e8abae64fe5efcd))
* dedicated view for the txDarwin output flow (c3000000) ([3fa5244](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/3fa5244604c7ba423e237d13289e8d595a59b148))
* dedicated view for the txDarwin output flow (c3000000) ([1d7a218](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/1d7a2187ed96c4e8d3e3c08d8d033347f2738ce5))
* **demo-app:** srt-camera viewer for the DMF-231 SRT ingest flow ([#14](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/14)) ([647fe35](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/647fe3552a5836929b0b9a5e73b944ae7e24e29e))
* **demo:** all tiles blend overlays on v210 (not I420) ([1614c05](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/1614c0523d5392309ad4e8c0f902af6bbebd96eb))
* **demo:** all tiles on v210 overlays (not I420) ([cf15583](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/cf155835f0953d889055d6c5358791b224a1e9c6))
* **demo:** MXL-1 = v210 overlays at 720p ([c60b27d](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/c60b27da0e69038b0c637bab9b1214470ae1b261))
* **demo:** MXL-1 = v210 overlays at 720p (reference tile) ([7b9597a](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/7b9597a2fb3a4e35951e4d68e888da5660198eb4))
* **demo:** MXL-1 back on the v210-overlay writer ([b4e6a74](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/b4e6a741d165ef7e397c7253da24ee8976eb652a))
* **demo:** MXL-1 back on the v210-overlay writer (reference tile) ([663051c](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/663051c1159dbbd319500e602661aa9b2dc0d51d))
* **demo:** Showcase-Screen — Instanzen links, Booking-Lifecycle rechts (DMF-425/426) ([#42](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/42)) ([67cc200](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/67cc2006bb80e8eba7849a5940018384c44b5391))
* expose per-flow media metadata (v210/I420, resolution, bitrate) ([ce3337e](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/ce3337ec5f01acbe35c80f3fd8ebcf1f8feb281f))
* **frontend:** bring back the txDarwin/SRT switcher as a second tab ([4a0e317](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/4a0e317bf2f457ad539f27d18c7f200a07019186))
* **frontend:** copy button on every detail-panel row ([b1273f5](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/b1273f5bf7a230512aeb311672c72263fed64215))
* **frontend:** copy button on every detail-panel row ([e02c71f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/e02c71f5c3bb4921c5161a162075a30f9b08b124))
* **frontend:** txDarwin/SRT switcher back as a second tab ([52e5b8a](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/52e5b8ade73fed4e92e181a008de85684e5487f1))
* initial Go demo app with Dockerfile, CI, and k8s manifests ([96a3ffc](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/96a3ffc67f41c15554830ce8cac535cd7239d1cd))
* mediamtx flow self-heal ([9a12b38](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/9a12b38e20e384851bd88f426265dbbbd5813daf))
* mediamtx with flow self-heal (qvest-digital/mediamtx-mxl) ([1adc1aa](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/1adc1aa4ccb67d638006a79116223e115bf0994e))
* move writer producer into the demo app (DMF-311) ([127c848](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/127c8488a0e7167a71a0ef9c86cbb37428b98cfe))
* multiviewer with 4 streams (MXL live + 3 GStreamer test sources) ([30579b1](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/30579b14292b546193eaf532c716ef9d0904edb7))
* **multiviewer:** list all MXL flows known to the operator ([c27f0c9](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/c27f0c9c0331d184826b5ec81da6753fdd18f888))
* **multiviewer:** per-flow live preview via mediamtx control API ([cc925f5](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/cc925f5ae6f589f87a8fa48aa2f34b01b82d4105))
* **multiviewer:** per-tile glass-to-glass latency + drift readout ([e8e214a](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/e8e214a8336ca259bdc7d68ece83b174b7414c1d))
* **mxl-k8s:** consume MXL flows via gateway + shim, drop reader hostPath ([43c1ff0](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/43c1ff05aa3690011a00694ba7c8846870227edb))
* **mxl-k8s:** Stage B/C — compositor consumes via shim, 9 MxlReceivers ([b399176](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/b3991764c844400aa8a8404140738afa4e55d921))
* **mxl-k8s:** Stage B/C — compositor consumes via shim, 9 MxlReceivers ([e7f75d3](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/e7f75d39ac52406c97de5fd0a18ece5c3cbf3e58))
* native MXL → mediamtx tile via hostPath share with reader pod ([a5f71d2](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/a5f71d2eaba3ab43e715a433c4e02f915e635f79))
* one writer pod per flow (1-4), 2x2 mosaic, RDMA metrics frontend ([ad5755a](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/ad5755acf963ab786efdb226fc45f3f4a7d62445))
* Patrick's demo ([c9c457b](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/c9c457b5d2bc2c8ae907c4ce3d953e056bfd15b3))
* per-flow 3-stream demo (drop compositor mosaic) ([30615cc](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/30615ccdb9ddbafa91db12a447ee3ca9c6c63a89))
* per-flow media metadata (v210/I420, resolution, bitrate) ([d14ddf4](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d14ddf4312dfb869b1d282b11a72c54e0ea9f746))
* per-flow RDMA metrics + kill controls, node pinning, resilient compositor ([2176569](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/2176569e9d0065e1a4d1ae9b16a6bd93642cf3a5))
* pull mediamtx-mxl from private GHCR via ESO-rendered secret ([04f07f4](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/04f07f4dbcf30b29f5fd8a42b235c33d691ed191))
* push k8s manifests as OCI artifact to GHCR ([07ca3e3](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/07ca3e34967d154c627f4de76ec573cbae4adc13))
* replace nginx Ingress with Istio HTTPRoute ([1ae3509](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/1ae35094b705f084d439d75c4d11ac06be1c61b1))
* replace nginx Ingress with Istio HTTPRoute ([5218ed1](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/5218ed1e58b687b18ca4870112367160b3af3607))
* server-side 3x3 mosaic composite, single HLS stream landing page ([6384193](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/63841934b2186e5d0e2420da2dc2954901a7e5c0))
* swap test-pattern tiles for two FrOSCon MP4 loops ([3bd070c](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/3bd070ceb0ef0bf5bbbf3702291bccc7f76d7c2a))
* switch multiviewer from HLS to WebRTC (WHEP) ([175f054](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/175f054589e5c25bf60e5c6df91227434872fc1c))
* **test-sources:** host-network transport and pictures that move ([#45](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/45)) ([cde5c67](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/cde5c676910f173969aa76e995018f3104e5dcdb))
* update landing page for Flux demo ([574693a](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/574693a9aa620c06a3a8162891e34b393d388ec2))
* **viewer:** Booking Out panel for the ac3demo txDarwin instance (DMF-298/303) ([#41](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/41)) ([12a1e4d](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/12a1e4ddbcee613f9fa45fb5111174f9ae105bbf))
* **webrtc:** EKS UDP NLB + stable DNS + loading indicator ([3d77ba1](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/3d77ba17dc7c0dd67b7344c5f8ff543b694ed617))
* **webrtc:** EKS UDP NLB + stable DNS, loading indicator ([10e50a0](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/10e50a02d8ac7d9f7e402ef6a1edf87b60afc123))
* **webrtc:** frontend plays via WHEP (WebRTC), HLS fallback ([5e3ad1f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/5e3ad1f40ab44dc80fc1e6c645144902a33bfac9))
* **webrtc:** frontend WHEP players (HLS fallback) ([776a7ce](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/776a7ceb44489afe656c63ef37881dc3820dfa9f))
* **webrtc:** WHEP + UDP ICE LB (sc) ([36c6081](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/36c6081054246c0a62e2c169c7f016f962776ac2))
* **webrtc:** WHEP signaling + UDP ICE LoadBalancer (sc) ([511642b](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/511642b05216146ae7bcd1f7195c0a9f3db694a6))


### Bug Fixes

* **booking:** speak English like the rest of the page ([#53](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/53)) ([673f5fe](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/673f5fed070e985cf7821d7baf5908d6f0081fcf))
* **booking:** Video-Kachel sprengt das Grid nicht mehr ([#54](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/54)) ([11aaff2](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/11aaff20ec5f8c8de73eb06febfca47f51a032a0))
* bump writer image to 1296-width build (÷48, clean v210 stride) ([089f0b3](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/089f0b3c4e4ded3ce7881026def2bfd73941215d))
* **caddy:** wrap /healthz in handle block so it actually serves ([b9e8210](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/b9e8210701bac25dfee92e890de04a8a2e1c16e6))
* **ci:** copy whole k8s tree into OCI artifact, not just *.yaml ([7803c46](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/7803c46ee91d999b746f63062731ac1b51bffa7d))
* **composite:** bump memory 3Gi -&gt; 8Gi (OOMKilled on 8-flow startup) ([bb4f449](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/bb4f449438879c48b2e99d8d93ab279723dae8c4))
* **composite:** ffmpeg drawtext rejects 3-hex color, use full [#888888](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/888888) ([7a82041](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/7a820413d387c31d0d7068bdd62d9dc3fd86086f))
* **composite:** switch to RTSP for both pull and publish, expose mediamtx:8554 ([280c77f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/280c77f6ec5933dd959f6729b3c885c597b4e1d2))
* **composite:** trim to six MXL flows until writer startup race is fixed ([367a57b](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/367a57b6ed0ef38ab711b61e0427f16e4d768215))
* **compositor:** align readers to flow head, not wall clock ([719331b](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/719331b64f190b9d379090f1fe2166a90a0ea20f))
* **compositor:** bounded leaky queues at fan-in / fan-out, appsrc backpressure ([031585d](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/031585ddf27a66963466f7e5b777805eff42b56a))
* **compositor:** build on libmxl-dev (has mxl headers); mxl-base has none ([44bbd84](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/44bbd84988c611002a5071d27611891043be1ced))
* **compositor:** bump go-mxl base 1.0.0-rc.5 → 1.0.0-rc.8 ([#5](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/5)) ([ecda28d](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/ecda28d4f0b40b3a9a0d0c66d759097c2bec2945))
* **compositor:** drop mpegtsmux, parse H264 directly for rtspclientsink ([3a320ee](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/3a320eea02e14ed0c8e1ea370ce29d5d50389207))
* **compositor:** frame geometry env 1296x720 ([3b8b323](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/3b8b3237c34760b25e7d96712bd8c72d4b8d8fb4))
* **compositor:** let gst auto-stamp PTS, add per-flow stats ticker ([3698908](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/36989086d2fa0ecbbee2789e041542cd117200ce))
* **compositor:** order frames by the grain's own index, not the requested one ([bf684ef](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/bf684effa4663ef63b08a55b010e6cad4038bfab))
* **compositor:** pace reads to grain rate, sample head not sequential ([6e54563](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/6e545637ac02050f1294485c5810e7d26afc9a84))
* **compositor:** read grains lagged behind the live head ([fcf4660](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/fcf4660fe73fe699347dd92f7f777fa7867c6e53))
* **compositor:** retry flow reader open at startup, don't deadlock ([0b053ba](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/0b053bad28a0713094976a115d1a99b56ae2e660))
* **compositor:** retry reader open forever, not a 5-min ceiling ([d52dcf4](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d52dcf4bb66b7eb1f4844b7a4638f7732d3139b2))
* **compositor:** set MXL_FRAME_WIDTH/HEIGHT to 1296x720 ([fe35292](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/fe35292b9a31e1c117b4796cb9d1dc36321e474b))
* **compositor:** switch base to ghcr.io/qvest-digital/go-mxl-{builder,runtime} ([cd74a8d](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/cd74a8d70cb676a9c54f1529eb5bac78cc48c7e0))
* **compositor:** switch base to ghcr.io/qvest-digital/go-mxl-{builder… ([7000f5f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/7000f5f21f04ccc63968fc3762f6ceb6e9d14efa))
* **compositor:** vendor mxl headers + build on mxl-base (no libmxl-dev) ([8e7a5b1](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/8e7a5b1de147b700acf2b017dc916a7cb4fca2e7))
* **demo-app:** srt-camera sourceOnDemand=false + frontend toggle button ([#16](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/16)) ([66e3d45](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/66e3d454a85c3f307d217062deab227d12622a7c))
* **demo:** band-aid — revert mxl-k8s consumer-side port ([d7611c3](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d7611c31a4e90cddf3d78d7e85bf61cff9317308))
* **demo:** keep SRT on low-latency WebRTC (baseline encode); only txdarwin-out on HLS ([9752956](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/97529568f1eae6f22a9ec48dc0e47ec719c36f32))
* **demo:** MXL-4 checkers-1 -&gt; checkers-8 (was mushy) ([5660bbf](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/5660bbf516eca8ba236d849b9402ca14bb0ed2f2))
* **demo:** MXL-4 pattern checkers-1 -&gt; checkers-8 ([dad11dd](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/dad11ddd61b9f94466b86331661f9f762a49296a))
* **demo:** play txDarwin/SRT switcher over HLS (WebRTC renders Main/High black) ([9bea61b](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/9bea61ba5d073433cb10029bfdba27c8a39c2935))
* **deploy:** switch composite to compositor-mxlk8s image ([#6](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/6)) ([e346770](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/e34677086f72cb2302dcdacd1c2b28de15869360))
* **frontend:** composite tab HLS-only (WebRTC can't do 2592x1440) ([cbe6795](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/cbe67953d3e3125a20bd6ebbb134c0dcda9c255f))
* **frontend:** composite tab uses HLS, not WebRTC ([2b2614f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/2b2614f51a3ac241a4ee452f78d4a65eba615a4e))
* **frontend:** remove HLS-lag header label ([dadbc1a](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/dadbc1ac25e739ef1f1196e8f3a952fe04f48281))
* **frontend:** remove HLS-lag header label ([3e03ae1](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/3e03ae1322cd4c9262c3e29a895e10b6faa5a3ab))
* **mediamtx:** bump hlsSegmentCount to 7 (LL-HLS minimum) ([6cf0280](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/6cf02803dfbd144191450df6f6e65c0925ffcd15))
* **mediamtx:** bump memory limit to fit ffmpeg libx264 1080p ([d5928cc](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d5928cc8a9f684f0ed5f3ab6c7494a699d2a2f03))
* **mediamtx:** correct image path to mxl-dmf-demo-app/mediamtx-mxl ([a38a5da](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/a38a5dac03de6fee5487d692914ce5dfe3273ee6))
* **mediamtx:** scale resources for 9 concurrent encoders ([2c9de7a](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/2c9de7af3952cfda595e3d38823bd5439e7e5c46))
* **metrics:** grant mxlflows RBAC + treat local (mirror-less) flows as live ([15bf5cd](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/15bf5cd0c08f71d0c68b052842f2a13ca2ebcfa1))
* **metrics:** mxlflows RBAC + local flows count as live (red dots while up) ([d7deea4](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d7deea4f8563e48050efd135af3ea5da67c56995))
* **metrics:** namespace-portable (own ns + bind default SA) ([fff76ea](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/fff76ea2efa73485c719e303155a4a053171d2fb))
* **metrics:** namespace-portable aggregator (EKS red dots) ([ae5512d](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/ae5512d9270cc4587a6856adaaa4fa9b86abb45c))
* **metrics:** qualify the instance API hostname with its namespace ([#51](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/51)) ([a3c549d](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/a3c549da380dfc9fb3966d4c2778e4175ef7c90b))
* **metrics:** read the reader from the modules list — this API has no item route ([#52](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/52)) ([d89cec4](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d89cec4d552fd646fa1259403a95de93bb820820))
* **mxl-receivers:** provider tcp (gateway efa unavailable) ([189bed5](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/189bed5d566564085ea0622fee72cb3d67cc8588))
* **mxl-receivers:** provider tcp (gateway efa unavailable) ([90545e3](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/90545e399cf7eb2e30370bb08b37ad9e31d62466))
* **mxl-receivers:** switch provider back to efa ([c9fc25f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/c9fc25f82236871991758fcfe7c99951c1af30c1))
* **mxl-receivers:** switch provider efa→tcp ([#4](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/4)) ([fad5b81](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/fad5b811b98cbbc14152bb24a136d06648e99ead))
* **mxl-receivers:** switch provider efa→verbs (gateway libfabric lacks EFA) ([d27e4fe](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/d27e4fe9f9f1f4f690d49cdd8c37a6a5b172ba51))
* **mxl-receivers:** switch provider verbs→efa (PR-65 gateway image has EFA) ([9c15a1c](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/9c15a1c3fe85604aa655ff745b9c7e7438f26e1c))
* portable placement (drop sc-only hostname pinning, unblocks EKS) ([890b533](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/890b533a9e3092f61e19e78959532dd03cfd894b))
* portable placement (drop sc-only hostname pinning) ([e1dd72e](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/e1dd72ef9a8e1a9615977b707996551520c8293d))
* **receivers:** mirror sources 2 and 3 cross-node like source 1 ([#50](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/50)) ([ba2fea4](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/ba2fea459d3019de504fad72128f1073c8198fff))
* remove invalid sourceOnDemand with publisher source ([e05dae7](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/e05dae75a10643e94fc5b937e6670363b873b40b))
* remove stale empty script tag breaking page ([bee7990](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/bee7990c9c3c6172128eca94fcabb7cf81352af7))
* remux SRT stream via FFmpeg to inject H264 SPS/PPS parameters ([3882c60](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/3882c6007776f46a3cfb3b80111537702df3b4af))
* revert to HLS, add repeat-headers to x264enc for SPS/PPS ([43caa36](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/43caa367e5ccb31f5b0af26b963b8ea297f4dbfd))
* rewrite MediaMTX redirect Location headers in HLS proxy ([0b912c6](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/0b912c6f357c7d9d67c22c310ce5704c47ae9f18))
* **scheduling:** co-locate txdarwin-output-viewer with composite on 2-node cluster ([aba0db8](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/aba0db8bdd38679a41c52ade888452f54a1ae07b))
* **scheduling:** co-locate txdarwin-output-viewer with composite on 2-node cluster ([ff5cc9e](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/ff5cc9ef8557b2afb588f323b456df24ad18f043))
* simplify MediaMTX config — direct SRT for all streams, remove FFmpeg remux ([7527481](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/752748180cf41ad3cf9c1956da8d96df273f6561))
* **test-sources:** brace-free shell vars — Flux postBuild ate them ([#43](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/43)) ([17ee0a4](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/17ee0a4aafc09b1a586752b4a8a09d338c013e34))
* **test-sources:** do not deadlock the cluster's own bring-up ([#47](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/47)) ([e6852d5](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/e6852d51e1882548720e73f52242d09ba521d807))
* **test-sources:** keep the SRT passphrase out of the pod log ([#44](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/44)) ([23f9a4f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/23f9a4f3312d83a23ca867a3fbe65137a4004c15))
* **test-sources:** prefer the bridge's node — cross-node UDP does not reach it ([#49](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/49)) ([fd3aacc](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/fd3aacc8840a488158ddcc4649815afafcdadbae))
* **test-sources:** wait for the bridge secret instead of requiring it ([#48](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/48)) ([5cb525b](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/5cb525b5aed98e13b94e7d55bf5a6a81065f34da))
* **txdarwin-viewer:** set grain geometry to 1296x720 for c3000000 ([6051843](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/60518438971ba1f6f56696ab2dadf70e119afb25))
* **txdarwin-viewer:** soft producer anti-affinity (unschedulable on EKS) ([b88e1b6](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/b88e1b66e0e4654c0cf2ad2f40a01d4170a8782b))
* **txdarwin-viewer:** soft producer anti-affinity (was unschedulable on EKS) ([2b0a96b](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/2b0a96b3fc0980be315a0145425218f0a3c44d70))
* **ui:** buffered HLS for txdarwin-out to absorb txDarwin's ~250ms gaps ([#9](https://github.com/qvest-digital/mxl-dmf-demo-app/issues/9)) ([134645b](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/134645bb7afa00440109f3680989e3dd0fde52eb))
* **ui:** keep 'MXL DMF COMPOSITE' title/branding, add source toggle beside it ([30712ef](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/30712ef247c5c51cf06aa405ae04678f17dd85bc))
* use correct restreamio/gstreamer tag (2026-05-07T12-07-24Z-prod) ([62c2af0](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/62c2af03f909d74b98fb79953c870af97e77470e))
* use correct restreamio/gstreamer tag (latest-prod-with-source) ([39d9d58](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/39d9d58eccb0077e9b2cb276f6fe0f4e8c460b87))
* use shell for gst-launch to avoid YAML arg quoting issues ([4e03fbb](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/4e03fbbd49f65b5f1e579da1ab34c033fa6024cb))
* use TCP probe for MediaMTX liveness (API port not enabled) ([c5d28d7](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/c5d28d75f08bd554dcc28c73920b900e43569d74))
* writer image 1296-width (compositor green tiles) ([1a5dae2](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/1a5dae2433a858eea7be0197579f857fb803e3c3))


### Performance

* **mediamtx:** keep mxl-stream-native source always-on ([eed7c1c](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/eed7c1c108382b09117543af4bd57174a7cbfba6))


### Code Refactoring

* consume upstream mediamtx-mxl image, drop local build ([7348463](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/7348463d1bdc3305e98b50a9d4dd95fb7be67075))
* drop Go demo-app, serve multiviewer from Caddy sidecar ([9d112b7](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/9d112b7eb78c7f6e88e75f22578e41a53b8d0d80))
* hash-suffixed ConfigMaps via kustomize configMapGenerator ([a8e8f8a](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/a8e8f8afcd030c8cd5638ce2f726b59774b41566))
* **httproute:** use hostname_suffix+cluster_domain pattern (DMF-193) ([f992b0f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/f992b0f51a1f6ed80b7e0d56c9484dd3ea5cd6e1))


### Continuous Integration

* **build:** publish PR-tagged OCI artifact so terraform PR envs can pin ([3586337](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/3586337a5df6878c7c64274f952ecbc1f3a90ef0))
* push manifests OCI to ECR instead of GHCR (DMF-311) ([6174d7f](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/6174d7fb8dd9c512720ca9ab3eb6cb2306c92ae6))


### Miscellaneous

* change demo ([c1083b2](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/c1083b2a64be9a565af0b505d39640cc748de6df))
* **frontend:** drop stale v210 footer line ([4240798](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/42407982e4d495c4086cc2295c16a50580a94cc4))
* **frontend:** drop stale v210/RDMA/compositor footer line ([2619886](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/2619886e4189488921ed3de54077b0e8919facf9))
* point writers at I420+720p GHCR image ([8709f83](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/8709f83144015e1d62c49930b65218db53cf19ba))
* point writers at the I420+720p GHCR image ([72eadf8](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/72eadf8afd0361be1dff270171a671c8742e80b9))
* remove SMPTE Bars tile ([52d2297](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/52d2297c0cb2b08296c1c338019add70e1cb6f88))
* rename Dockerfile.mediamtx-mxl to Dockerfile ([c5301e7](https://github.com/qvest-digital/mxl-dmf-demo-app/commit/c5301e77d71087400e6ad6640579f84eadbc917e))
