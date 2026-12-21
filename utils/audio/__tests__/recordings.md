# 튜너 녹음 회귀 테스트

`npm test -- --runInBand --watchman=false utils/audio`로 실행한다.
`recordings.json`은 각 음의 첫 2초에서 얻은 [Hz, clarity, RMS] 배열이다.
주파수 0은 검출 실패를 뜻한다. 원본 오디오는 포함하지 않는다.

## 출처와 변환

- [Nicholas Brosowsky의 tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments/tree/master/samples) · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
  guitar-acoustic E2 A2 D3 G3 B3 E4, bass-electric E1 G2, cello C2 G2 D3 A3, violin A4 E5의 MP3를 사용했다.
- [iainmccurdy의 Freesound 우쿨렐레 녹음](https://freesound.org/people/iainmccurdy/sounds/697060/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  C4, E4, G4, A4의 고음질 MP3 미리듣기 파일을 사용했다. Freesound ID는 각각 697060, 697064, 697067, 697069다.

macOS afconvert로 48 kHz 모노 16비트 PCM으로 변환하고 32768로 나눈 Float 값을 사용했다.
각 파일마다 expo-pcm-stream 0.2.2의 iOS PitchAnalyzer를 새로 생성했다.
1024개씩 순서대로 입력하고 남은 불완전한 블록은 제외했다.
무음 기준은 0.002, 주파수 범위는 instruments.ts의 stringRange다.
주파수는 소수점 5자리, clarity는 4자리, RMS는 6자리까지 저장했다.
Jest는 저장된 이벤트부터 재생하므로 네이티브 검출기나 분석 창을 변경하면 녹음에서 다시 추출해야 한다.

## 변경 전후 비교

첫 표시 시간은 파일 시작부터 엔진이 처음 음정을 반환한 블록 끝까지의 시간이다.
변화량은 음정이 표시된 첫 8개 블록을 제외한 뒤 인접한 센트 값 차이의 절댓값을 평균했다.
녹음별 평균에 같은 가중치를 주었다. 비브라토 등 연주 자체의 변화도 포함한다.

| 악기 | 녹음 수 | 분석 창 | 첫 표시 평균 ms | 평균 변화량 cents/hop |
| --- | ---: | --- | --- | --- |
| 기타 | 6 | 4096 유지 | 113.8 → 113.8 | 0.1105 → 0.0730 |
| 베이스 | 2 | 8192 유지 | 192 → 192 | 0.0655 → 0.0544 |
| 첼로 | 4 | 4096 유지 | 106.7 → 106.7 | 1.2493 → 0.9322 |
| 우쿨렐레 | 4 | 4096 → 2048 | 106.7 → 64 | 0.0706 → 0.0842 |
| 바이올린 | 2 | 4096 → 2048 | 106.7 → 85.3 | 2.6886 → 2.1523 |
| 전체 | 18 | | 118.5 → 106.7 | 0.6362 → 0.4954 |

표시된 블록 중 다른 줄로 표시된 경우는 변경 전 0/1577, 변경 후 0/1586이었다.
IN TUNE 블록은 528개에서 449개로 줄었다. 녹음의 음 이름만 알고 각 순간의 실제 음정은 알 수 없으므로 완료 판정의 정답률을 의미하지 않는다.
우쿨렐레는 변화량이 약 0.014센트 증가했지만 2블록 빠른 첫 표시를 선택했다.
실제 마이크, 기기 부하, 화면 애니메이션 지연은 이 비교에 포함하지 않았다.
