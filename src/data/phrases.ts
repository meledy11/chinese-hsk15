export interface LevelPhrase {
  zh: string
  pinyin: string
  ru: string
  level: number
}

/** Частотные фразы по уровням HSK — по 12 фраз на уровень. */
export const levelPhrases: LevelPhrase[] = [
  // ---------- HSK 1 ----------
  { zh: '你好吗？', pinyin: 'Nǐ hǎo ma?', ru: 'Как дела?', level: 1 },
  { zh: '我很好，谢谢。', pinyin: 'Wǒ hěn hǎo, xièxie.', ru: 'У меня всё хорошо, спасибо.', level: 1 },
  { zh: '你叫什么名字？', pinyin: 'Nǐ jiào shénme míngzi?', ru: 'Как тебя зовут?', level: 1 },
  { zh: '我叫安娜。', pinyin: 'Wǒ jiào Ānnà.', ru: 'Меня зовут Анна.', level: 1 },
  { zh: '这是我的书。', pinyin: 'Zhè shì wǒ de shū.', ru: 'Это моя книга.', level: 1 },
  { zh: '他在学校。', pinyin: 'Tā zài xuéxiào.', ru: 'Он в школе.', level: 1 },
  { zh: '今天天气怎么样？', pinyin: 'Jīntiān tiānqì zěnmeyàng?', ru: 'Какая сегодня погода?', level: 1 },
  { zh: '我想喝水。', pinyin: 'Wǒ xiǎng hē shuǐ.', ru: 'Я хочу пить воду.', level: 1 },
  { zh: '我们一起去饭馆吧。', pinyin: 'Wǒmen yìqǐ qù fànguǎn ba.', ru: 'Пойдём вместе в ресторан.', level: 1 },
  { zh: '这个多少钱？', pinyin: 'Zhège duōshao qián?', ru: 'Сколько это стоит?', level: 1 },
  { zh: '我喜欢中国。', pinyin: 'Wǒ xǐhuan Zhōngguó.', ru: 'Мне нравится Китай.', level: 1 },
  { zh: '明天见！', pinyin: 'Míngtiān jiàn!', ru: 'Увидимся завтра!', level: 1 },

  // ---------- HSK 2 ----------
  { zh: '我已经吃过饭了。', pinyin: 'Wǒ yǐjīng chī guò fàn le.', ru: 'Я уже ел.', level: 2 },
  { zh: '还没准备好。', pinyin: 'Hái méi zhǔnbèi hǎo.', ru: 'Ещё не готово.', level: 2 },
  { zh: '因为下雨，我没去学校。', pinyin: 'Yīnwèi xiàyǔ, wǒ méi qù xuéxiào.', ru: 'Из-за дождя я не пошёл в школу.', level: 2 },
  { zh: '虽然很远，但是很方便。', pinyin: 'Suīrán hěn yuǎn, dànshì hěn fāngbiàn.', ru: 'Хотя далеко, но удобно.', level: 2 },
  { zh: '从家走到学校要二十分钟。', pinyin: 'Cóng jiā zǒudào xuéxiào yào èrshí fēnzhōng.', ru: 'От дома до школы идти двадцать минут.', level: 2 },
  { zh: '你能帮我一下吗？', pinyin: 'Nǐ néng bāng wǒ yí xià ma?', ru: 'Можешь мне немного помочь?', level: 2 },
  { zh: '这个比那个便宜。', pinyin: 'Zhège bǐ nàge piányi.', ru: 'Это дешевле того.', level: 2 },
  { zh: '我会说一点儿中文。', pinyin: 'Wǒ huì shuō yì diǎnr Zhōngwén.', ru: 'Я умею немного говорить по-китайски.', level: 2 },
  { zh: '请等一下。', pinyin: 'Qǐng děng yí xià.', ru: 'Подождите немного.', level: 2 },
  { zh: '他跑得比我快。', pinyin: 'Tā pǎo de bǐ wǒ kuài.', ru: 'Он бежит быстрее меня.', level: 2 },
  { zh: '昨天我去看了电影。', pinyin: 'Zuótiān wǒ qù kàn le diànyǐng.', ru: 'Вчера я ходил смотреть фильм.', level: 2 },
  { zh: '你应该多休息。', pinyin: 'Nǐ yīnggāi duō xiūxi.', ru: 'Тебе следует больше отдыхать.', level: 2 },

  // ---------- HSK 3 ----------
  { zh: '请把手机关了。', pinyin: 'Qǐng bǎ shǒujī guān le.', ru: 'Пожалуйста, выключи телефон.', level: 3 },
  { zh: '我的眼镜被弟弟拿走了。', pinyin: 'Wǒ de yǎnjìng bèi dìdi ná zǒu le.', ru: 'Мои очки забрал младший брат.', level: 3 },
  { zh: '只有努力学习，才会进步。', pinyin: 'Zhǐyǒu nǔlì xuéxí, cái huì jìnbù.', ru: 'Только усердно учась, можно прогрессировать.', level: 3 },
  { zh: '他一边看书，一边听音乐。', pinyin: 'Tā yìbiān kàn shū, yìbiān tīng yīnyuè.', ru: 'Он читает и слушает музыку одновременно.', level: 3 },
  { zh: '中文越学越有意思。', pinyin: 'Zhōngwén yuè xué yuè yǒu yìsi.', ru: 'Чем больше учишь китайский, тем интереснее.', level: 3 },
  { zh: '我已经看完这本书了。', pinyin: 'Wǒ yǐjīng kàn wán zhè běn shū le.', ru: 'Я уже дочитал эту книгу.', level: 3 },
  { zh: '跑步跑得满头大汗。', pinyin: 'Pǎobù pǎo de mǎn tóu dà hàn.', ru: 'После бега — весь в поту.', level: 3 },
  { zh: '天气越来越冷了。', pinyin: 'Tiānqì yuè lái yuè lěng le.', ru: 'Погода становится всё холоднее.', level: 3 },
  { zh: '不好意思，麻烦你了。', pinyin: 'Bù hǎoyìsi, máfan nǐ le.', ru: 'Извините, побеспокоил вас.', level: 3 },
  { zh: '我对中国文化很感兴趣。', pinyin: 'Wǒ duì Zhōngguó wénhuà hěn gǎn xìngqù.', ru: 'Мне очень интересна китайская культура.', level: 3 },
  { zh: '我打算明年去北京留学。', pinyin: 'Wǒ dǎsuàn míngnián qù Běijīng liúxué.', ru: 'Я планирую в следующем году поехать учиться в Пекин.', level: 3 },
  { zh: '跑步对身体有好处。', pinyin: 'Pǎobù duì shēntǐ yǒu hǎochù.', ru: 'Бег полезен для здоровья.', level: 3 },

  // ---------- HSK 4 ----------
  { zh: '不管怎么样，我们先商量一下。', pinyin: 'Bùguǎn zěnmeyàng, wǒmen xiān shāngliang yí xià.', ru: 'Как бы ни было, давай сначала обсудим.', level: 4 },
  { zh: '尽管很累，他还是把工作做完了。', pinyin: 'Jǐnguǎn hěn lèi, tā háishi bǎ gōngzuò zuò wán le.', ru: 'Несмотря на усталость, он всё же закончил работу.', level: 4 },
  { zh: '这件事之所以很成功，是因为大家一起努力。', pinyin: 'Zhè jiàn shì zhī suǒyǐ hěn chénggōng, shì yīnwèi dàjiā yìqǐ nǔlì.', ru: 'То, что это дело удалось, объясняется тем, что все старались вместе.', level: 4 },
  { zh: '快一点儿，否则要迟到了。', pinyin: 'Kuài yì diǎnr, fǒuzé yào chídào le.', ru: 'Поторопись, иначе опоздаешь.', level: 4 },
  { zh: '孩子笑着跑进来了。', pinyin: 'Háizi xiào zhe pǎo jìnlái le.', ru: 'Ребёнок, улыбаясь, вбежал.', level: 4 },
  { zh: '这件小事使我很感动。', pinyin: 'Zhè jiàn xiǎo shì shǐ wǒ hěn gǎndòng.', ru: 'Эта мелочь меня очень растрогала.', level: 4 },
  { zh: '祝你工作顺利！', pinyin: 'Zhù nǐ gōngzuò shùnlì!', ru: 'Желаю успехов в работе!', level: 4 },
  { zh: '身体怎么样？好些了吗？', pinyin: 'Shēntǐ zěnmeyàng? Hǎo xiē le ma?', ru: 'Как здоровье? Уже лучше?', level: 4 },
  { zh: '完全没问题，你放心吧。', pinyin: 'Wánquán méi wèntí, nǐ fàng xīn ba.', ru: 'Совершенно никаких проблем, не волнуйся.', level: 4 },
  { zh: '到底发生了什么事？', pinyin: 'Dàodǐ fāshēng le shénme shì?', ru: 'Что же случилось?', level: 4 },
  { zh: '随便坐，请喝杯茶。', pinyin: 'Suíbiàn zuò, qǐng hē bēi chá.', ru: 'Садитесь где удобно, выпейте чаю.', level: 4 },
  { zh: '大家都同意这个计划了。', pinyin: 'Dàjiā dōu tóngyì zhège jìhuà le.', ru: 'Все уже согласились с этим планом.', level: 4 },

  // ---------- HSK 5 ----------
  { zh: '不仅要学好汉字，而且要多多练习。', pinyin: 'Bùjǐn yào xuéhǎo Hànzì, érqiě yào duōduō liànxí.', ru: 'Нужно не только хорошо знать иероглифы, но и много практиковаться.', level: 5 },
  { zh: '我一回到家就躺在沙发上休息。', pinyin: 'Wǒ yí huí dào jiā jiù tǎng zài shāfā shàng xiūxi.', ru: 'Как только я возвращаюсь домой, сразу ложусь отдыхать на диван.', level: 5 },
  { zh: '与其抱怨，不如想办法解决问题。', pinyin: 'Yǔqí bàoyuàn, bùrú xiǎng bànfǎ jiějué wèntí.', ru: 'Лучше не жаловаться, а думать, как решить проблему.', level: 5 },
  { zh: '在他的帮助下，我完成了论文。', pinyin: 'Zài tā de bāngzhù xià, wǒ wánchéng le lùnwén.', ru: 'С его помощью я завершил работу.', level: 5 },
  { zh: '事情比想象中难多了。', pinyin: 'Shìqing bǐ xiǎngxiàng zhōng nán duō le.', ru: 'Дело оказалось намного сложнее, чем представлялось.', level: 5 },
  { zh: '换句话说，健康比什么都重要。', pinyin: 'Huàn jù huà shuō, jiànkāng bǐ shénme dōu zhòngyào.', ru: 'Другими словами, здоровье важнее всего.', level: 5 },
  { zh: '众所周知，学习需要耐心和坚持。', pinyin: 'Zhòngsuǒzhōuzhī, xuéxí xūyào nàixīn hé jiānchí.', ru: 'Как всем известно, учёба требует терпения и упорства.', level: 5 },
  { zh: '总而言之，我们一起努力吧！', pinyin: 'Zǒngéryánzhī, wǒmen yìqǐ nǔlì ba!', ru: 'Одним словом, давайте постараемся вместе!', level: 5 },
  { zh: '归根结底，决定成败的是行动。', pinyin: 'Guīgēnjiēdǐ, juédìng chéng bài de shì xíngdòng.', ru: 'В конечном счёте успех решает действие.', level: 5 },
  { zh: '由此可见，提前准备非常重要。', pinyin: 'Yóucǐkějiàn, tíqián zhǔnbèi fēicháng zhòngyào.', ru: 'Из этого видно: заблаговременная подготовка очень важна.', level: 5 },
  { zh: '他本来打算今天来，可是临时有事。', pinyin: 'Tā běnlái dǎsuàn jīntiān lái, kěshì línshí yǒu shì.', ru: 'Он изначально собирался прийти сегодня, но внезапно появились дела.', level: 5 },
  { zh: '这件事一言难尽，以后再慢慢说。', pinyin: 'Zhè jiàn shì yìyán nán jìn, yǐhòu zài mànman shuō.', ru: 'Это дело трудно рассказать в двух словах, поговорим позже подробно.', level: 5 },
]
