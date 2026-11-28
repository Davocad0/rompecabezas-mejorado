import Phaser from 'phaser'
import {
  CLAVE_IMAGEN,
  CLAVE_MADERA,
  COLORES,
  FUENTE_TIPO,
  nombrePieza
} from '../scenes/piezas.js'

// Entidad Ficha: un tipo móvil de madera.
// Tiene un valor (el número) y se dibuja con su trozo de la imagen si
// hay imagen, o como bloque de madera con el número entintado si no.
//
// Partes: el canto (sombra fija abajo) y el cuerpo (lo que se levanta
// cuando la ficha se puede mover). Un punto bermellón marca que la
// ficha ya está en su lugar.
export default class Ficha extends Phaser.GameObjects.Container {
  constructor(scene, { valor, x, y, lado, tamano, conImagen }) {
    super(scene, x, y)

    this.valor = valor
    this.lado = lado

    this.canto = scene.add.graphics()
    this.dibujarCanto(3)

    this.cuerpo = scene.add.container(0, 0)

    if (conImagen) {
      const pieza = scene.add.image(0, 0, CLAVE_IMAGEN, nombrePieza(tamano, valor))
        .setDisplaySize(lado, lado)

      const borde = scene.add.rectangle(0, 0, lado, lado)
        .setStrokeStyle(2, 0xf6e2c5, 0.85)

      // Número pequeño en la esquina como ayuda para ordenar
      const radio = Math.max(11, lado * 0.13)
      const insignia = scene.add.circle(
        -lado / 2 + radio + 5,
        -lado / 2 + radio + 5,
        radio,
        COLORES.tinta,
        0.82
      )

      const numero = scene.add.text(insignia.x, insignia.y, String(valor), {
        fontFamily: FUENTE_TIPO,
        fontSize: `${Math.floor(radio * 1.05)}px`,
        color: '#F2EADB'
      }).setOrigin(0.5)

      this.cuerpo.add([pieza, borde, insignia, numero])
      this.ayudaNumero = [insignia, numero]
    } else {
      const madera = scene.add.image(0, 0, CLAVE_MADERA).setDisplaySize(lado, lado)

      const numero = scene.add.text(0, -lado * 0.02, String(valor), {
        fontFamily: FUENTE_TIPO,
        fontSize: `${Math.floor(lado * (tamano >= 5 ? 0.42 : 0.5))}px`,
        color: '#221A14'
      }).setOrigin(0.5)

      // Leve brillo bajo el número, como tinta sobre madera
      numero.setShadow(0, 1, 'rgba(255,255,255,0.35)', 0)

      this.cuerpo.add([madera, numero])
    }

    const radioPunto = Math.max(4, lado * 0.055)

    this.punto = scene.add.circle(
      lado / 2 - radioPunto * 2.2,
      lado / 2 - radioPunto * 2.6,
      radioPunto,
      COLORES.bermellon
    ).setStrokeStyle(2, 0xffffff, 0.4).setVisible(false)

    this.cuerpo.add(this.punto)

    // Tapa para la «niebla» del modo batalla: madera lisa, sin número
    this.tapa = scene.add.image(0, 0, CLAVE_MADERA).setDisplaySize(lado, lado).setVisible(false)
    this.cuerpo.add(this.tapa)

    this.add([this.canto, this.cuerpo])

    this.setSize(lado, lado)
    this.setInteractive({ useHandCursor: true })

    scene.add.existing(this)
  }

  dibujarCanto(alto) {
    const { lado } = this
    const radio = Math.max(5, lado * 0.06)

    this.canto.clear()
    this.canto.fillStyle(0x140a04, 0.18)
    this.canto.fillRoundedRect(-lado / 2 + 2, -lado / 2 + alto + 4, lado - 4, lado, radio)
    this.canto.fillStyle(COLORES.canto, 1)
    this.canto.fillRoundedRect(-lado / 2, -lado / 2 + alto, lado, lado, radio)
  }

  // Solo las fichas con imagen tienen un número que se puede ocultar;
  // en las fichas de madera el número es la ficha.
  mostrarNumero(visible) {
    for (const parte of this.ayudaNumero ?? []) parte.setVisible(visible)
  }

  // Niebla: la ficha se ve como madera lisa, sin número ni imagen
  cubrir(cubierta) {
    this.tapa.setVisible(cubierta)
  }

  // Pequeño salto cuando su fila queda completa
  festejar(retraso = 0) {
    this.scene.tweens.add({
      targets: this.cuerpo,
      scale: 1.07,
      duration: 110,
      delay: retraso,
      yoyo: true,
      ease: 'Quad.Out'
    })
  }

  marcarEnLugar(enLugar) {
    this.punto.setVisible(enLugar)
  }

  // Las fichas que se pueden mover se ven levantadas
  levantar(movible) {
    if (this.movible === movible) return

    this.movible = movible
    this.cuerpo.y = movible ? -3 : 0
    this.dibujarCanto(movible ? 5 : 3)
  }

  // Pequeña sacudida cuando se toca una ficha que no se puede mover
  sacudir() {
    if (this.sacudiendo) return

    this.sacudiendo = true

    const x = this.x

    this.scene.tweens.add({
      targets: this,
      x: x + 5,
      duration: 45,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        this.x = x
        this.sacudiendo = false
      }
    })
  }

  deslizarA(x, y, alTerminar, duracion = 180) {
    // Si estaba sacudiéndose, se corta la sacudida y se desliza igual
    this.scene.tweens.killTweensOf(this)
    this.sacudiendo = false

    this.scene.tweens.add({
      targets: this,
      x,
      y,
      duration: duracion,
      // Un rebote mínimo al llegar, como una ficha de madera que golpea
      ease: 'Back.Out',
      easeParams: [1.1],
      onComplete: alTerminar
    })
  }
}
